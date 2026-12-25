const { NOW_IST, REGISTERED_COUNT, EVENT_END } = require('../../common/sql');

const EVENT_HOURS = `(SELECT COALESCE(SUM(hours_logged), 0) FROM attendance WHERE status = 'present')`;
const TASK_HOURS = `(SELECT COALESCE(SUM(hours_awarded), 0) FROM tasks WHERE status = 'completed' AND is_deleted = FALSE)`;

/** completed_at survives archiving, so archived events still count as completed. */
const COMPLETED_EVENTS = `(SELECT COUNT(*) FROM events WHERE completed_at IS NOT NULL AND is_deleted = FALSE)`;

const count = (from) => `(SELECT COUNT(*) FROM ${from})::integer`;

const impactSummary = async (db) =>
    (
        await db.query(`
            SELECT
                ${EVENT_HOURS}::float AS event_hours,
                ${TASK_HOURS}::float AS task_hours,
                ${count(`users WHERE role = 'volunteer' AND is_active = TRUE`)} AS total_volunteers,
                (SELECT COUNT(*) FROM users u WHERE u.role = 'volunteer' AND u.is_active = TRUE AND (
                    EXISTS (SELECT 1 FROM attendance a WHERE a.volunteer_id = u.user_id AND a.status = 'present')
                    OR EXISTS (SELECT 1 FROM tasks t WHERE t.assigned_to = u.user_id AND t.status = 'completed' AND t.is_deleted = FALSE)
                ))::integer AS active_volunteers,
                ${count('events WHERE is_deleted = FALSE')} AS events_created,
                ${COMPLETED_EVENTS}::integer AS events_completed,
                ${count(`events WHERE status = 'published' AND is_deleted = FALSE`)} AS events_active,
                ${count('tasks WHERE is_deleted = FALSE')} AS tasks_created,
                ${count(`tasks WHERE status = 'completed' AND is_deleted = FALSE`)} AS tasks_completed,
                ${count(`attendance WHERE status = 'present'`)} AS attendances,
                ${count(`attendance WHERE status IN ('registered', 'present')`)} AS registrations,
                ${count('certificates WHERE revoked_at IS NULL')} AS certificates,
                ${count(`certificates WHERE revoked_at IS NULL AND type = 'master'`)} AS master_certificates,
                ${count(`certificates WHERE revoked_at IS NULL AND type = 'event'`)} AS event_certificates,
                ${count(`certificates WHERE revoked_at IS NULL AND type = 'task'`)} AS task_certificates,
                ${count('user_badges')} AS badges`)
    ).rows[0];

const impactByCategory = async (db) =>
    (
        await db.query(`
            SELECT e.category, COUNT(DISTINCT e.event_id)::integer AS events_count,
                   COALESCE(SUM(a.hours_logged), 0)::float AS hours_logged,
                   COUNT(a.attendance_id)::integer AS volunteer_participations
            FROM events e LEFT JOIN attendance a ON a.event_id = e.event_id AND a.status = 'present'
            WHERE e.is_deleted = FALSE AND (e.status = 'published' OR e.completed_at IS NOT NULL)
            GROUP BY e.category ORDER BY hours_logged DESC, events_count DESC`)
    ).rows;

const rankDistribution = async (db) =>
    (
        await db.query(`
            SELECT r.name AS rank_name, r.min_hours::float AS min_hours, r.color_hex, r.icon_name,
                   COUNT(u.user_id)::integer AS volunteer_count
            FROM ranks r
            LEFT JOIN volunteer_dashboard_stats s ON s.current_rank = r.name
            LEFT JOIN users u ON u.user_id = s.user_id AND u.is_active = TRUE
            GROUP BY r.rank_id ORDER BY r.min_hours`)
    ).rows;

const adminOverview = async (db) =>
    (
        await db.query(`
            SELECT
                ${count(`users WHERE role = 'volunteer' AND is_active = TRUE`)} AS total_active_volunteers,
                ${count(`users WHERE role = 'volunteer' AND created_at >= date_trunc('month', ${NOW_IST}) AT TIME ZONE 'Asia/Kolkata'`)} AS new_volunteers_this_month,
                (${EVENT_HOURS} + ${TASK_HOURS})::numeric(10,2) AS total_seva_hours,
                ${COMPLETED_EVENTS}::integer AS total_completed_events,
                ${count(`events e WHERE e.is_deleted = FALSE AND e.status = 'published' AND CURRENT_TIMESTAMP < ${EVENT_END}`)} AS upcoming_published_events,
                ${count(`events e WHERE e.is_deleted = FALSE AND e.status = 'published' AND CURRENT_TIMESTAMP >= ${EVENT_END}`)} AS events_awaiting_completion,
                ${count(`events WHERE is_deleted = FALSE AND status = 'draft'`)} AS action_required_drafts`)
    ).rows[0];

const topVolunteers = async (db) =>
    (
        await db.query(`
            SELECT u.user_id, u.first_name, u.last_name, s.total_hours_logged, s.total_activities_attended
            FROM volunteer_dashboard_stats s JOIN users u ON u.user_id = s.user_id
            WHERE u.is_active = TRUE AND s.total_hours_logged > 0
            ORDER BY s.total_hours_logged DESC LIMIT 5`)
    ).rows;

const upcomingEvents = async (db) =>
    (
        await db.query(`
            SELECT e.event_id, e.title, e.event_date, e.start_time, e.volunteers_needed, ${REGISTERED_COUNT} AS current_registered_count
            FROM events e
            WHERE e.is_deleted = FALSE AND e.status = 'published' AND CURRENT_TIMESTAMP < ${EVENT_END}
            ORDER BY e.event_date, e.start_time LIMIT 5`)
    ).rows;

const recentActivity = async (db) =>
    (
        await db.query(`
            SELECT t.log_id, t.timestamp, u.first_name AS actor_first_name, u.last_name AS actor_last_name, e.title AS event_title,
                   CASE WHEN t.action LIKE 'Admin manually updated attendance%' THEN 'Attendance updated' ELSE t.action END AS action
            FROM event_timeline t
            LEFT JOIN users u ON u.user_id = t.user_id
            LEFT JOIN events e ON e.event_id = t.event_id
            WHERE t.action NOT LIKE '%QR Generated'
            ORDER BY t.timestamp DESC LIMIT 5`)
    ).rows;

module.exports = {
    impactSummary, impactByCategory, rankDistribution, adminOverview, topVolunteers, upcomingEvents, recentActivity,
};
