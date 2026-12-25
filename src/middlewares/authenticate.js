const { pool } = require('../config/database');
const { unauthorized, forbidden } = require('../common/errors');
const { verifySessionToken } = require('../modules/auth/tokens');
const authRepository = require('../modules/auth/auth.repository');

/**
 * Checks the token AND the account behind it, so deactivated users and tokens
 * issued before a password change are rejected immediately.
 */
async function authenticate(req, _res, next) {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthorized('Access denied. No valid token provided.', 'TOKEN_MISSING');

    const claims = verifySessionToken(token);
    const user = await authRepository.findSession(pool, claims.userId);
    if (!user || !user.is_active || user.token_version !== claims.tokenVersion) {
        throw unauthorized('Session expired. Please log in again.', 'TOKEN_REVOKED');
    }
    req.user = { userId: user.user_id, role: user.role };
    next();
}

const requireRole = (role) => (req, _res, next) =>
    next(req.user?.role === role ? undefined : forbidden(`Access denied. ${role === 'admin' ? 'Admin' : 'Volunteer'} privileges required.`));

module.exports = { authenticate, requireRole };
