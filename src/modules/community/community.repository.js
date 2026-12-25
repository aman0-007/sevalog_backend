const { ACTIONS } = require('../events/timeline.repository');

const PUBLIC_ACTIONS = [ACTIONS.published, ACTIONS.completed, ACTIONS.cancelled];

/** Milestones worth sharing: badges and event announcements, not the internal audit log. */
const feed = async (db, limit) =>
    (
        await db.query(
            `SELECT t.log_id, t.action, t.timestamp, u.first_name, LEFT(u.last_name, 1) AS last_name_initial, e.title AS event_title
             FROM event_timeline t
             JOIN users u ON u.user_id = t.user_id AND u.is_active = TRUE
             LEFT JOIN events e ON e.event_id = t.event_id
             WHERE (t.action = ANY($2::text[]) OR t.action LIKE 'Earned the %') AND COALESCE(e.is_deleted, FALSE) = FALSE
             ORDER BY t.timestamp DESC LIMIT $1`,
            [limit, PUBLIC_ACTIONS]
        )
    ).rows;

const GROUPS = {
    global: { tag: `'Global'`, filter: 'TRUE' },
    city: { tag: 'u.city', filter: 'LOWER(TRIM(u.city)) = LOWER(TRIM(me.city))' },
    college: { tag: 'u.college_name', filter: 'LOWER(TRIM(u.college_name)) = LOWER(TRIM(me.college_name))' },
};

/** City and college boards contain people from the caller's own city or college. */
const leaderboard = async (db, type, userId, limit) =>
    (
        await db.query(
            `SELECT u.first_name, LEFT(u.last_name, 1) AS last_name_initial, ${GROUPS[type].tag} AS group_tag,
                    s.total_hours_logged AS total_hours, (u.user_id = me.user_id) AS is_me
             FROM volunteer_dashboard_stats s
             JOIN users u ON u.user_id = s.user_id AND u.is_active = TRUE
             CROSS JOIN (SELECT user_id, city, college_name FROM users WHERE user_id = $1) me
             WHERE ${GROUPS[type].filter}
             ORDER BY s.total_hours_logged DESC, u.first_name, u.user_id LIMIT $2`,
            [userId, limit]
        )
    ).rows;

module.exports = { feed, leaderboard };
