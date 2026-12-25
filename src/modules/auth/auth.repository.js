const findSession = async (db, userId) =>
    (await db.query('SELECT user_id, role, admin_level, is_active, token_version, email_verified_at FROM users WHERE user_id = $1', [userId])).rows[0];

const findActiveByEmail = async (db, email) =>
    (
        await db.query(
            `SELECT user_id, first_name, last_name, email, role, admin_level, password_hash, token_version, email_verified_at
             FROM users WHERE LOWER(email) = $1 AND is_active = TRUE`,
            [email]
        )
    ).rows[0];

const findCredentials = async (db, userId) =>
    (await db.query('SELECT user_id, role, email, password_hash, token_version FROM users WHERE user_id = $1 AND is_active = TRUE', [userId])).rows[0];

/** Accounts (active or not) already using this email or phone, optionally ignoring one user. */
const findConflicts = async (db, { email = null, phone = null, exceptUserId = null }) =>
    (
        await db.query(
            `SELECT user_id, email, phone_number, is_active FROM users
             WHERE (LOWER(email) = $1::text OR phone_number = $2::text) AND ($3::uuid IS NULL OR user_id <> $3::uuid)`,
            [email, phone, exceptUserId]
        )
    ).rows;

const findProfile = async (db, userId) =>
    (
        await db.query(
            `SELECT user_id, role, admin_level, email_verified_at, first_name, last_name, email, phone_number, college_name, profession,
                    city, state, blood_group, is_active, created_at
             FROM users WHERE user_id = $1 AND is_active = TRUE`,
            [userId]
        )
    ).rows[0];

/** Stores the new hash and invalidates every token issued so far. */
const updatePassword = async (db, userId, passwordHash) =>
    (
        await db.query(
            `UPDATE users SET password_hash = $1, token_version = token_version + 1
             WHERE user_id = $2 AND is_active = TRUE
             RETURNING user_id, role, token_version`,
            [passwordHash, userId]
        )
    ).rows[0];

/** Confirms the address, but only while the account still uses it. */
const markEmailVerified = async (db, userId, email) =>
    (
        await db.query(
            `UPDATE users SET email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
             WHERE user_id = $1 AND email = $2 AND is_active = TRUE RETURNING user_id`,
            [userId, email]
        )
    ).rows[0];

module.exports = { findSession, findActiveByEmail, findCredentials, findConflicts, findProfile, updatePassword, markEmailVerified };
