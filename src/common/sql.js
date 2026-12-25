/** SQL fragments and helpers shared by the repositories. */
const NOW_IST = `(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')`;
const EVENT_START = `((e.event_date + e.start_time) AT TIME ZONE 'Asia/Kolkata')`;
const EVENT_END = `((e.event_date + e.end_time) AT TIME ZONE 'Asia/Kolkata')`;

const REGISTERED_COUNT = `(
    SELECT COUNT(*) FROM attendance a
    WHERE a.event_id = e.event_id AND a.status IN ('registered', 'present')
)::integer`;

/** Can people still sign up (directly or for the waitlist)? */
const REGISTRATION_OPEN = `(
    e.status = 'published'
    AND CURRENT_TIMESTAMP < ${EVENT_START}
    AND (e.registration_deadline IS NULL OR CURRENT_TIMESTAMP <= e.registration_deadline)
)`;

/** A published event is upcoming until it starts, then ongoing until an admin closes it. */
const DYNAMIC_STATUS = `(CASE
    WHEN e.status <> 'published' THEN e.status::text
    WHEN CURRENT_TIMESTAMP < ${EVENT_START} THEN 'upcoming'
    ELSE 'ongoing'
END)`;

const HAS_ENDED = `(CURRENT_TIMESTAMP > ${EVENT_END})`;

/** Escape %, _ and \ so user input is matched literally in ILIKE. */
const likePattern = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/** Collects positional parameters: `p.add(value)` returns '$n'. */
class Params {
    constructor(initial = []) {
        this.values = [...initial];
    }
    add(value) {
        this.values.push(value);
        return `$${this.values.length}`;
    }
}

/**
 * Build "col = $1, ..." from an object. Column names must come from a schema
 * (never from raw input); undefined values are skipped.
 */
function setClause(fields, params) {
    return Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([column, value]) => `${column} = ${params.add(value)}`)
        .join(', ');
}

module.exports = {
    NOW_IST, EVENT_START, EVENT_END, REGISTERED_COUNT, REGISTRATION_OPEN, DYNAMIC_STATUS, HAS_ENDED,
    likePattern, Params, setClause,
};
