const CERTIFICATE = `
    SELECT c.certificate_id, c.type, c.hours_credited, c.issued_at, c.description, c.revoked_at,
           COALESCE(e.title, t.title) AS event_title, e.event_date, u.first_name, u.last_name
    FROM certificates c
    JOIN users u ON u.user_id = c.user_id
    LEFT JOIN events e ON e.event_id = c.event_id
    LEFT JOIN tasks t ON t.task_id = c.task_id`;

const listForUser = async (db, userId) =>
    (await db.query(`${CERTIFICATE} WHERE c.user_id = $1 AND c.revoked_at IS NULL ORDER BY c.issued_at DESC`, [userId])).rows;

const findForUser = async (db, id, userId) =>
    (await db.query(`${CERTIFICATE} WHERE c.certificate_id = $1 AND c.user_id = $2 AND c.revoked_at IS NULL`, [id, userId])).rows[0];

const findById = async (db, id) => (await db.query(`${CERTIFICATE} WHERE c.certificate_id = $1`, [id])).rows[0];

module.exports = { listForUser, findForUser, findById };
