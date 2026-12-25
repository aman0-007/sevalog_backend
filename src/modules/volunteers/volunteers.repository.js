const { likePattern, Params, setClause, EVENT_END } = require('../../common/sql');

const SORT_COLUMNS = {
    created: (dir) => `u.created_at ${dir}`,
    name: (dir) => `u.first_name ${dir}, u.last_name ${dir}`,
    hours: (dir) => `total_hours_served ${dir}`,
};

const PROFILE_FIELDS = `
    u.first_name, u.last_name, u.email, u.phone_number, u.date_of_birth, u.gender, u.blood_group,
    u.residential_address, u.city, u.state, u.pincode,
    u.emergency_contact_name, u.emergency_contact_relation, u.emergency_contact_number, u.medical_conditions,
    u.education_level, u.college_name, u.profession, u.skills, u.languages_spoken, u.interested_activities, u.created_at`;

/** `columns` comes from the schema's allow-list; undefined values use the column default. */
async function create(db, columns) {
    const entries = Object.entries(columns).filter(([, v]) => v !== undefined && v !== null);
    const { rows } = await db.query(
        `INSERT INTO users (role, ${entries.map(([c]) => c).join(', ')})
         VALUES ('volunteer', ${entries.map((_, i) => `$${i + 1}`).join(', ')})
         RETURNING user_id, first_name, last_name, email, role, admin_level, token_version, email_verified_at`,
        entries.map(([, v]) => v)
    );
    return rows[0];
}

const findProfile = async (db, userId) =>
    (await db.query(`SELECT ${PROFILE_FIELDS} FROM users u WHERE u.user_id = $1 AND u.role = 'volunteer' AND u.is_active = TRUE`, [userId])).rows[0];

async function update(db, userId, columns) {
    const params = new Params();
    let set = setClause(columns, params);
    // A new address has to be confirmed again
    if (columns.email) set += `, email_verified_at = CASE WHEN email = ${params.add(columns.email)} THEN email_verified_at END`;
    const { rows } = await db.query(
        `UPDATE users SET ${set} WHERE user_id = ${params.add(userId)} AND role = 'volunteer'
         RETURNING user_id, first_name, last_name, email, phone_number, email_verified_at`,
        params.values
    );
    return rows[0];
}

async function list(db, { search, status, sortBy, sortOrder, limit, offset }) {
    const params = new Params();
    const where = [`u.role = 'volunteer'`];
    if (search) {
        const term = params.add(likePattern(search));
        where.push(`(CONCAT_WS(' ', u.first_name, u.last_name) ILIKE ${term} OR u.email ILIKE ${term} OR u.phone_number ILIKE ${term})`);
    }
    if (status) where.push(`u.is_active = ${status === 'active' ? 'TRUE' : 'FALSE'}`);

    const { rows } = await db.query(
        `SELECT u.user_id, u.role, u.first_name, u.last_name, u.email, u.phone_number, u.city, u.created_at, u.is_active,
                COALESCE(s.total_hours_logged, 0) AS total_hours_served,
                COUNT(*) OVER()::integer AS full_count
         FROM users u
         LEFT JOIN volunteer_dashboard_stats s ON s.user_id = u.user_id
         WHERE ${where.join(' AND ')}
         ORDER BY ${SORT_COLUMNS[sortBy](sortOrder)}, u.user_id
         LIMIT ${params.add(limit)} OFFSET ${params.add(offset)}`,
        params.values
    );
    return rows;
}

const findDetails = async (db, userId) =>
    (
        await db.query(
            `SELECT u.user_id, u.role, u.is_active, ${PROFILE_FIELDS},
                    COALESCE(s.total_hours_logged, 0) AS total_hours_served,
                    COALESCE(s.total_activities_attended, 0) AS total_activities_count
             FROM users u
             LEFT JOIN volunteer_dashboard_stats s ON s.user_id = u.user_id
             WHERE u.user_id = $1 AND u.role = 'volunteer'`,
            [userId]
        )
    ).rows[0];

const attendanceHistory = async (db, userId) =>
    (
        await db.query(
            `SELECT a.attendance_id, a.status, a.hours_logged, a.check_in_time, a.check_out_time, a.admin_remarks,
                    e.event_id, e.title, e.event_date
             FROM attendance a JOIN events e ON e.event_id = a.event_id
             WHERE a.volunteer_id = $1
             ORDER BY e.event_date DESC, a.created_at DESC`,
            [userId]
        )
    ).rows;

const deactivate = async (db, userId, adminId) =>
    (
        await db.query(
            `UPDATE users
             SET is_active = FALSE, deleted_at = CURRENT_TIMESTAMP, deleted_by = $2, token_version = token_version + 1
             WHERE user_id = $1 AND role = 'volunteer' AND is_active = TRUE
             RETURNING user_id`,
            [userId, adminId]
        )
    ).rows[0];

const reactivate = async (db, userId) =>
    (
        await db.query(
            `UPDATE users SET is_active = TRUE, deleted_at = NULL, deleted_by = NULL
             WHERE user_id = $1 AND role = 'volunteer' AND is_active = FALSE
             RETURNING user_id`,
            [userId]
        )
    ).rows[0];

/** Locks the open events this volunteer signed up for. Events are always locked before attendance rows. */
const lockUpcomingEvents = async (db, userId) =>
    db.query(
        `SELECT e.event_id FROM events e
         WHERE e.status IN ('draft', 'published')
           AND EXISTS (SELECT 1 FROM attendance a WHERE a.event_id = e.event_id AND a.volunteer_id = $1 AND a.status IN ('registered', 'waitlisted'))
         ORDER BY e.event_id FOR UPDATE`,
        [userId]
    );

/** Withdraws the volunteer from events that are not over yet; returns the event IDs. */
const withdrawFromUpcoming = async (db, userId) =>
    (
        await db.query(
            `UPDATE attendance a
             SET status = 'withdrawn', admin_remarks = 'System auto-withdraw: Account deactivated.'
             FROM events e
             WHERE a.event_id = e.event_id AND a.volunteer_id = $1
               AND a.status IN ('registered', 'waitlisted')
               AND e.status IN ('draft', 'published') AND CURRENT_TIMESTAMP < ${EVENT_END}
             RETURNING a.event_id`,
            [userId]
        )
    ).rows.map((r) => r.event_id);

const dashboardStats = async (db, userId) =>
    (
        await db.query(
            `SELECT total_activities_attended, total_hours_logged, current_rank, current_rank_icon, current_rank_color,
                    next_rank_hours, earned_badges
             FROM volunteer_dashboard_stats WHERE user_id = $1`,
            [userId]
        )
    ).rows[0];

const upcomingCommitments = async (db, userId) =>
    (
        await db.query(
            `SELECT e.event_id, e.title, e.event_date, e.start_time, e.end_time, e.location_name, e.location_address
             FROM attendance a JOIN events e ON e.event_id = a.event_id
             WHERE a.volunteer_id = $1 AND a.status = 'registered' AND e.is_deleted = FALSE
               AND e.status = 'published' AND CURRENT_TIMESTAMP < ${EVENT_END}
             ORDER BY e.event_date, e.start_time LIMIT 3`,
            [userId]
        )
    ).rows;

const recentHistory = async (db, userId) =>
    (
        await db.query(
            `SELECT e.event_id, e.title, e.category, e.event_date, a.hours_logged, a.check_in_time, a.check_out_time
             FROM attendance a JOIN events e ON e.event_id = a.event_id
             WHERE a.volunteer_id = $1 AND a.status = 'present'
             ORDER BY e.event_date DESC LIMIT 5`,
            [userId]
        )
    ).rows;

module.exports = {
    create, findProfile, update, list, findDetails, attendanceHistory, deactivate, reactivate,
    lockUpcomingEvents, withdrawFromUpcoming,
    dashboardStats, upcomingCommitments, recentHistory,
};
