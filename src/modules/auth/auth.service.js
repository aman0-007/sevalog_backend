const { pool } = require('../../config/database');
const { env } = require('../../config/env');
const { unauthorized, badRequest, notFound, conflict } = require('../../common/errors');
const mailer = require('../../common/mailer');
const passwordResetEmail = require('../../templates/passwordResetEmail');
const repository = require('./auth.repository');
const volunteersRepository = require('../volunteers/volunteers.repository');
const { toColumns } = require('../volunteers/volunteers.schema');
const { hashPassword, verifyPassword } = require('./passwords');
const { signSessionToken, signResetToken, isValidResetToken } = require('./tokens');

const toSession = (user) => ({
    token: signSessionToken(user),
    user: { userId: user.user_id, firstName: user.first_name, lastName: user.last_name, email: user.email, role: user.role },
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

async function deliverResetLink(user) {
    const resetUrl = `${env.frontendUrl}/reset-password/${user.user_id}/${signResetToken(user)}`;
    if (!mailer.isConfigured && !env.isProduction) {
        console.info(`[auth] email is not configured, password reset link for local development: ${resetUrl}`);
        return;
    }
    await mailer.sendMail({ to: user.email, ...passwordResetEmail({ name: user.first_name, email: user.email, resetUrl }) });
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
}

async function getCurrentUser(userId) {
    const u = await repository.findProfile(pool, userId);
    if (!u) throw notFound('User account not found or deactivated.');
    return {
        userId: u.user_id, role: u.role, firstName: u.first_name, lastName: u.last_name, fullName: `${u.first_name} ${u.last_name}`,
        email: u.email, phoneNumber: u.phone_number, collegeName: u.college_name, profession: u.profession, city: u.city, state: u.state,
        bloodGroup: u.blood_group, isActive: u.is_active, createdAt: u.created_at,
    };
}

module.exports = { assertContactIsFree, register, login, changePassword, requestPasswordReset, resetPassword, getCurrentUser };
