/** Every JWT the API issues or accepts goes through this file. */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../../config/env');
const { unauthorized, badRequest } = require('../../common/errors');

const ALGORITHM = 'HS256';
const RESET_TOKEN_TTL = '15m';
const QR_TOKEN_TTL = '30s';

const sign = (payload, secret, expiresIn) => jwt.sign(payload, secret, { algorithm: ALGORITHM, expiresIn });
const verify = (token, secret) => jwt.verify(token, secret, { algorithms: [ALGORITHM] });

const signSessionToken = (user) =>
    sign({ userId: user.user_id, role: user.role, tokenVersion: user.token_version }, env.jwt.secret, env.jwt.expiresIn);

function verifySessionToken(token) {
    let claims;
    try {
        claims = verify(token, env.jwt.secret);
    } catch (err) {
        if (err.name === 'TokenExpiredError') throw unauthorized('Session expired. Please log in again.', 'TOKEN_EXPIRED');
        throw unauthorized('Invalid token. Please log in again.', 'TOKEN_INVALID');
    }
    if (!claims.userId) throw unauthorized('Invalid token. Please log in again.', 'TOKEN_INVALID');
    // Tokens issued before token versions existed count as version 0.
    return { userId: claims.userId, tokenVersion: claims.tokenVersion ?? 0 };
}

// The current password hash is part of the key, so a reset link stops working
// as soon as the password changes.
const resetSecret = (passwordHash) => `${env.jwt.secret}${passwordHash}`;
const signResetToken = (user) => sign({ userId: user.user_id, purpose: 'reset' }, resetSecret(user.password_hash), RESET_TOKEN_TTL);

function isValidResetToken(token, user) {
    try {
        return verify(token, resetSecret(user.password_hash)).userId === user.user_id;
    } catch {
        return false;
    }
}

const signQrToken = (eventId, action) => sign({ eventId, action, nonce: crypto.randomUUID() }, env.jwt.secret, QR_TOKEN_TTL);

/** Returns the event ID. Errors are 400, not 401: the user's own session is fine. */
function verifyQrToken(token, action) {
    let claims;
    try {
        claims = verify(token, env.jwt.secret);
    } catch (err) {
        const expired = err.name === 'TokenExpiredError';
        throw badRequest(expired ? 'QR code has expired.' : 'Invalid QR code.', expired ? 'QR_EXPIRED' : 'QR_INVALID');
    }
    if (!claims.eventId || claims.action !== action) throw badRequest(`This is not a ${action} QR code.`, 'QR_WRONG_TYPE');
    return claims.eventId;
}

module.exports = { signSessionToken, verifySessionToken, signResetToken, isValidResetToken, signQrToken, verifyQrToken };
