const { Params, setClause } = require('../../common/sql');

const lockForVolunteer = async (db, eventId, volunteerId) =>
    (await db.query('SELECT * FROM attendance WHERE event_id = $1 AND volunteer_id = $2 FOR UPDATE', [eventId, volunteerId])).rows[0];

const lockById = async (db, eventId, attendanceId) =>
    (await db.query('SELECT * FROM attendance WHERE event_id = $1 AND attendance_id = $2 FOR UPDATE', [eventId, attendanceId])).rows[0];

/**
 * Sign up, or sign up again after withdrawing. Signing up again starts fresh,
 * including the place in the waitlist (created_at).
 */
const signUp = async (db, eventId, volunteerId, status) =>
    (
        await db.query(
            `INSERT INTO attendance (event_id, volunteer_id, status) VALUES ($1, $2, $3)
             ON CONFLICT (event_id, volunteer_id) DO UPDATE
             SET status = EXCLUDED.status, created_at = CURRENT_TIMESTAMP, check_in_time = NULL, check_out_time = NULL,
                 hours_logged = 0, admin_remarks = NULL, marked_by = NULL
             RETURNING *`,
            [eventId, volunteerId, status]
        )
    ).rows[0];

async function update(db, attendanceId, fields) {
    const params = new Params();
    const set = setClause(fields, params);
    return (await db.query(`UPDATE attendance SET ${set} WHERE attendance_id = ${params.add(attendanceId)} RETURNING *`, params.values)).rows[0];
}

const setStatusForEvent = (db, eventId, from, to) =>
    db.query('UPDATE attendance SET status = $3 WHERE event_id = $1 AND status = ANY($2::attendance_status[])', [eventId, from, to]);

/** Check out everybody still checked in; a database trigger works out their hours. */
const checkOutRemaining = (db, eventId, at) =>
    db.query(
        `UPDATE attendance SET check_out_time = GREATEST(check_in_time, $2::timestamptz)
         WHERE event_id = $1 AND status = 'present' AND check_in_time IS NOT NULL AND check_out_time IS NULL`,
        [eventId, at]
    );

/** Move up to `places` people, first come first served. Returns their user IDs. */
const promoteOldestWaitlisted = async (db, eventId, places) =>
    (
        await db.query(
            `UPDATE attendance SET status = 'registered'
             WHERE attendance_id IN (
                 SELECT attendance_id FROM attendance WHERE event_id = $1 AND status = 'waitlisted'
                 ORDER BY created_at, attendance_id LIMIT $2
             ) RETURNING volunteer_id`,
            [eventId, places]
        )
    ).rows.map((r) => r.volunteer_id);

const roster = async (db, eventId) =>
    (
        await db.query(
            `SELECT a.attendance_id, a.status AS attendance_status, a.check_in_time, a.check_out_time, a.hours_logged, a.admin_remarks,
                    a.created_at AS registered_at, u.user_id, u.first_name, u.last_name, u.email, u.phone_number
             FROM attendance a JOIN users u ON u.user_id = a.volunteer_id
             WHERE a.event_id = $1 ORDER BY a.created_at`,
            [eventId]
        )
    ).rows;

module.exports = { lockForVolunteer, lockById, signUp, update, setStatusForEvent, checkOutRemaining, promoteOldestWaitlisted, roster };
