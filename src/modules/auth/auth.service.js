const { pool } = require('../../config/database');
const { env } = require('../../config/env');
const { unauthorized, badRequest, notFound, conflict } = require('../../common/errors');
const mailer = require('../../common/mailer');
const passwordResetEmail = require('../../templates/passwordResetEmail');
const verifyEmail = require('../../templates/verifyEmail');
const repository = require('./auth.repository');
const volunteersRepository = require('../volunteers/volunteers.repository');
const { toColumns } = require('../volunteers/volunteers.schema');
const { hashPassword, verifyPassword } = require('./passwords');
const { signSessionToken, signResetToken, isValidResetToken, signEmailToken, readEmailToken } = require('./tokens');

/** What the website needs to know about access; the level only exists for admins. */
const access = (u) => ({ role: u.role, adminLevel: u.role === 'admin' ? u.admin_level : null, emailVerified: Boolean(u.email_verified_at) });

const toSession = (user) => ({
    token: signSessionToken(user),
    user: { userId: user.user_id, firstName: user.first_name, lastName: user.last_name, email: user.email, ...access(user) },
});

/** Throws 409 when the email or phone belongs to another account. */
async function assertContactIsFree({ email, phone, exceptUserId }) {
    const [taken] = await repository.findConflicts(pool, { email, phone, exceptUserId });
    if (!taken) return;
    const field = email && taken.email.toLowerCase() === email ? 'email' : 'phone number';
    throw taken.is_active
        ? conflict(`An active account with this ${field} already exists.`, 'ACCOUNT_EXISTS')
        : conflict(`An account with this ${field} was deactivated. Please contact an administrator to restore it.`, 'ACCOUNT_DEACTIVATED');
}

async function register({ password, email, phoneNumber, ...profile }) {
    await assertContactIsFree({ email, phone: phoneNumber });
    const user = await volunteersRepository.create(pool, {
        ...toColumns(profile),
        email,
        phone_number: phoneNumber,
        password_hash: await hashPassword(password),
    });
    sendVerification(user);
    return toSession(user);
}

async function login({ email, password }) {
    const user = await repository.findActiveByEmail(pool, email);
    const matches = await verifyPassword(password, user?.password_hash);
    if (!user || !matches) throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    return toSession(user);
}

/** Signs out every other device and returns a fresh token for this one. */
async function changePassword(userId, { currentPassword, newPassword }) {
    const user = await repository.findCredentials(pool, userId);
    if (!user) throw notFound('User not found.');
    if (!(await verifyPassword(currentPassword, user.password_hash))) {
        throw badRequest('Incorrect current password.', 'INVALID_CURRENT_PASSWORD');
    }
    const updated = await repository.updatePassword(pool, userId, await hashPassword(newPassword));
    return { token: signSessionToken(updated) };
}

/** Emails a link. Without email settings a development server prints it instead. */
async function deliverLink(user, url, content) {
    if (!mailer.isConfigured && !env.isProduction) {
        if (env.nodeEnv !== 'test') console.info(`[auth] email is not configured, link for local development: ${url}`);
        return;
    }
    await mailer.sendMail({ to: user.email, ...content });
}

function deliverResetLink(user) {
    const resetUrl = `${env.frontendUrl}/reset-password/${user.user_id}/${signResetToken(user)}`;
    return deliverLink(user, resetUrl, passwordResetEmail({ name: user.first_name, email: user.email, resetUrl }));
}

/** In the background: a mail problem must not undo a registration. The dashboard offers a new link. */
function sendVerification(user) {
    // After "#", so the token is never sent to a server or written to a log.
    const verifyUrl = `${env.frontendUrl}/frontend/verify-email.html#${signEmailToken(user)}`;
    deliverLink(user, verifyUrl, verifyEmail({ name: user.first_name, email: user.email, verifyUrl }))
        .catch((err) => console.error('[auth] verification email failed:', err.message));
}

async function resendVerification(userId) {
    const user = await repository.findProfile(pool, userId);
    if (!user) throw notFound('User not found.');
    if (!user.email_verified_at) sendVerification(user);
}

async function confirmEmail({ token }) {
    const claims = readEmailToken(token);
    if (!claims || !(await repository.markEmailVerified(pool, claims.userId, claims.email))) {
        throw badRequest('This confirmation link is invalid or has expired.', 'VERIFY_LINK_INVALID');
    }
}

/**
 * Never reveals whether the account exists: same answer either way, and the
 * email is sent in the background so the response time does not differ.
 */
async function requestPasswordReset({ email }) {
    const user = await repository.findActiveByEmail(pool, email);
    if (user) deliverResetLink(user).catch((err) => console.error('[auth] password reset email failed:', err.message));
}

async function resetPassword({ userId, token }, { newPassword }) {
    const user = await repository.findCredentials(pool, userId);
    if (!user || !isValidResetToken(token, user)) {
        throw badRequest('Password reset link is invalid or has expired.', 'RESET_LINK_INVALID');
    }
    await repository.updatePassword(pool, userId, await hashPassword(newPassword));
    // The link arrived by email, so the address is theirs.
    await repository.markEmailVerified(pool, userId, user.email);
}

async function getCurrentUser(userId) {
    const u = await repository.findProfile(pool, userId);
    if (!u) throw notFound('User account not found or deactivated.');
    return {
        userId: u.user_id, ...access(u), firstName: u.first_name, lastName: u.last_name, fullName: `${u.first_name} ${u.last_name}`,
        email: u.email, phoneNumber: u.phone_number, collegeName: u.college_name, profession: u.profession, city: u.city, state: u.state,
        bloodGroup: u.blood_group, isActive: u.is_active, createdAt: u.created_at,
    };
}

module.exports = {
    assertContactIsFree, register, login, changePassword, requestPasswordReset, resetPassword, getCurrentUser,
    sendVerification, resendVerification, confirmEmail,
};
