#!/usr/bin/env node
/**
 * Create an admin, or reset the password of an existing one.
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... [ADMIN_FIRST_NAME=...] [ADMIN_LAST_NAME=...] [ADMIN_LEVEL=full|coordinator] npm run admin:create
 * Coordinators run events, tasks and the gallery, but see no health or personal details
 * and cannot change accounts. New admins are full admins unless ADMIN_LEVEL says otherwise.
 */
const { z } = require('zod');
const { pool } = require('../src/config/database');
const s = require('../src/common/schemas');
const { hashPassword } = require('../src/modules/auth/passwords');

const input = z.object({
    ADMIN_EMAIL: s.email,
    ADMIN_PASSWORD: s.newPassword,
    ADMIN_FIRST_NAME: z.string().trim().min(1).max(50).default('System'),
    ADMIN_LAST_NAME: z.string().trim().min(1).max(50).default('Admin'),
    ADMIN_LEVEL: z.enum(['full', 'coordinator']).optional(),
});

async function main() {
    const parsed = input.safeParse(process.env);
    if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'));
    const v = parsed.data;
    const hash = await hashPassword(v.ADMIN_PASSWORD);

    const { rows } = await pool.query('SELECT user_id, role FROM users WHERE LOWER(email) = $1', [v.ADMIN_EMAIL]);
    if (rows[0]?.role === 'volunteer') throw new Error('This email belongs to a volunteer account. Use a different email for the admin.');
    if (rows[0]) {
        await pool.query(
            `UPDATE users SET password_hash = $1, is_active = TRUE, token_version = token_version + 1, admin_level = COALESCE($3, admin_level)
             WHERE user_id = $2`,
            [hash, rows[0].user_id, v.ADMIN_LEVEL || null]
        );
        console.log('Admin password updated. Existing sessions were signed out.');
        return;
    }
    await pool.query(
        `INSERT INTO users (role, first_name, last_name, email, password_hash, profession, admin_level, email_verified_at)
         VALUES ('admin', $1, $2, $3, $4, 'System Administrator', $5, CURRENT_TIMESTAMP)`,
        [v.ADMIN_FIRST_NAME, v.ADMIN_LAST_NAME, v.ADMIN_EMAIL, hash, v.ADMIN_LEVEL || 'full']
    );
    console.log('Admin account created.');
}

main()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
