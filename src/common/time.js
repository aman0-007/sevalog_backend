/** The organisation runs on India time, whatever timezone the server uses. */
const IST_OFFSET = '+05:30';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 'YYYY-MM-DD' for the given instant, in India. */
const istDate = (instant = new Date()) => new Date(instant.getTime() + 330 * MINUTE).toISOString().slice(0, 10);

/** Instant for a calendar date and wall-clock time in India. */
const istInstant = (date, time) => new Date(`${date}T${time}${IST_OFFSET}`);

/** Parse an ISO timestamp; one without an offset is India time. Null when invalid. */
function parseIstDateTime(value) {
    const text = value.trim().replace(' ', 'T');
    const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/i.test(text);
    const withTime = text.includes('T') ? text : `${text}T00:00`;
    const parsed = new Date(hasOffset ? text : `${withTime}${IST_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

module.exports = { MINUTE, HOUR, DAY, istDate, istInstant, parseIstDateTime };
