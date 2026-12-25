const path = require('path');
const { AppError, notFound, fromDatabaseError } = require('../common/errors');

const NOT_FOUND_PAGE = path.join(__dirname, '../../404.html');

function notFoundHandler(req, res, next) {
    if (req.path.startsWith('/api')) return next(notFound('Endpoint not found.'));
    return res.status(404).sendFile(NOT_FOUND_PAGE);
}

function toAppError(err) {
    if (err instanceof AppError) return err;
    if (err.type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
    if (err.type === 'entity.too.large') return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request is too large.');
    return fromDatabaseError(err) || new AppError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}

// Express recognises error handlers by their four arguments.
function errorHandler(err, req, res, _next) {
    const appError = toAppError(err);
    if (appError.status >= 500) console.error(`[error] ${req.method} ${req.baseUrl}${req.route?.path || ''}:`, err);
    if (res.headersSent) return res.end();
    return res.status(appError.status).json({
        success: false,
        code: appError.code,
        message: appError.message,
        ...(appError.details ? { errors: appError.details } : {}),
    });
}

module.exports = { notFoundHandler, errorHandler };
