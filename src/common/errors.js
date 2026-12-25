/** An error whose message is safe to show to the API client. */
class AppError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.name = 'AppError';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

const badRequest = (message, code = 'BAD_REQUEST', details) => new AppError(400, code, message, details);
const unauthorized = (message, code = 'UNAUTHORIZED') => new AppError(401, code, message);
const forbidden = (message, code = 'FORBIDDEN') => new AppError(403, code, message);
const notFound = (message, code = 'NOT_FOUND') => new AppError(404, code, message);
const conflict = (message, code = 'CONFLICT') => new AppError(409, code, message);

const CONSTRAINT_MESSAGES = {
    chk_time_order: 'End time must be after start time.',
    chk_volunteer_limits: 'Maximum volunteers must be greater than or equal to minimum volunteers.',
    chk_registration_deadline: 'Registration deadline cannot be after the event ends.',
    chk_checkout_after_checkin: 'Check-out time must be after check-in time.',
    chk_college_or_profession: 'Either College Name or Profession must be provided.',
    users_email_key: 'An account with this email already exists.',
    users_phone_number_key: 'An account with this phone number already exists.',
    unique_volunteer_per_event: 'You are already registered for this event.',
};

// Connection failures, overload, and conflicts between simultaneous transactions.
const UNAVAILABLE = /^(08|53|57P0|40)/;
const SOCKET_ERRORS = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EHOSTUNREACH', 'EAI_AGAIN']);

/** Translate PostgreSQL / network failures into an AppError, or return null. */
function fromDatabaseError(err) {
    const code = err && err.code;
    const known = CONSTRAINT_MESSAGES[err?.constraint];

    if (code === '23505') return conflict(known || 'This record already exists.', 'DUPLICATE');
    if (code === '23514') return badRequest(known || 'The data violates a business rule.', 'CONSTRAINT_VIOLATION');
    if (code === '23503') return badRequest('A referenced record does not exist.', 'INVALID_REFERENCE');
    if (code === '23502') return badRequest('A required field is missing.', 'MISSING_FIELD');
    if (typeof code === 'string' && code.startsWith('22')) return badRequest('One of the values has an invalid format or length.', 'INVALID_VALUE');
    if (SOCKET_ERRORS.has(code) || UNAVAILABLE.test(code || '') || /timeout exceeded when trying to connect|Connection terminated/.test(err?.message || '')) {
        return new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable. Please try again shortly.');
    }
    return null;
}

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, fromDatabaseError };
