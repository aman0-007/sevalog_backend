const { Params, setClause } = require('../../common/sql');

const TASK_VIEW = `
    SELECT t.*, e.title AS event_title,
           c.first_name AS creator_first, c.last_name AS creator_last, COALESCE(c.is_active, FALSE) AS creator_is_active,
           a.first_name AS assignee_first, a.last_name AS assignee_last`;
const TASK_JOINS = `
    FROM tasks t
    LEFT JOIN events e ON e.event_id = t.event_id
    LEFT JOIN users c ON c.user_id = t.created_by
    LEFT JOIN users a ON a.user_id = t.assigned_to`;

const lock = async (db, taskId) =>
    (
        await db.query(
            `SELECT t.*, COALESCE((SELECT c.is_active FROM users c WHERE c.user_id = t.created_by), FALSE) AS creator_is_active
             FROM tasks t WHERE t.task_id = $1 AND t.is_deleted = FALSE FOR UPDATE OF t`,
            [taskId]
        )
    ).rows[0];

async function insert(db, fields) {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined && v !== null);
    const { rows } = await db.query(
        `INSERT INTO tasks (${entries.map(([c]) => c).join(', ')}) VALUES (${entries.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
        entries.map(([, v]) => v)
    );
    return rows[0];
}

async function update(db, taskId, fields) {
    const params = new Params();
    const set = setClause(fields, params);
    return (await db.query(`UPDATE tasks SET ${set} WHERE task_id = ${params.add(taskId)} RETURNING *`, params.values)).rows[0];
}

const isActiveUser = async (db, userId) =>
    (await db.query('SELECT 1 FROM users WHERE user_id = $1 AND is_active = TRUE', [userId])).rowCount > 0;

const listActiveAdmins = async (db) =>
    (await db.query(`SELECT user_id, first_name, last_name, role FROM users WHERE role = 'admin' AND is_active = TRUE ORDER BY first_name, last_name`)).rows;

const log = (db, taskId, userId, action) =>
    db.query('INSERT INTO task_timeline (task_id, user_id, action) VALUES ($1, $2, $3)', [taskId, userId, action]);

async function list(db, { event_id, status, assigned_to, limit, offset }) {
    const params = new Params();
    const where = ['t.is_deleted = FALSE'];
    if (event_id) where.push(`t.event_id = ${params.add(event_id)}`);
    if (status) where.push(`t.status = ${params.add(status)}`);
    if (assigned_to) where.push(`t.assigned_to = ${params.add(assigned_to)}`);
    const { rows } = await db.query(
        `${TASK_VIEW}, COUNT(*) OVER()::integer AS full_count ${TASK_JOINS}
         WHERE ${where.join(' AND ')} ORDER BY t.created_at DESC, t.task_id
         LIMIT ${params.add(limit)} OFFSET ${params.add(offset)}`,
        params.values
    );
    return rows;
}

const listVisibleTo = async (db, userId, { limit, offset }) =>
    (
        await db.query(
            `${TASK_VIEW} ${TASK_JOINS}
             WHERE t.is_deleted = FALSE AND (t.assigned_to = $1 OR t.is_public = TRUE)
             ORDER BY (t.assigned_to = $1) DESC, t.created_at DESC, t.task_id LIMIT $2 OFFSET $3`,
            [userId, limit, offset]
        )
    ).rows;

const findById = async (db, taskId) => (await db.query(`${TASK_VIEW} ${TASK_JOINS} WHERE t.task_id = $1 AND t.is_deleted = FALSE`, [taskId])).rows[0];

const timeline = async (db, taskId) =>
    (
        await db.query(
            `SELECT l.action, l.timestamp, u.first_name, u.last_name
             FROM task_timeline l LEFT JOIN users u ON u.user_id = l.user_id
             WHERE l.task_id = $1 ORDER BY l.timestamp DESC`,
            [taskId]
        )
    ).rows;

module.exports = { lock, insert, update, isActiveUser, listActiveAdmins, log, list, listVisibleTo, findById, timeline };
