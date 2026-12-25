#!/usr/bin/env node
/** Demo data for local development: one admin, three volunteers, a few events and a task. */
const { env } = require('../src/config/env');
const { pool, withTransaction } = require('../src/config/database');
const { DAY, istDate } = require('../src/common/time');
const { hashPassword } = require('../src/modules/auth/passwords');

const PASSWORD = 'local-demo-1234';
const day = (offset) => istDate(new Date(Date.now() + offset * DAY));

async function main() {
    if (env.isProduction) throw new Error('Demo data must not be loaded in production.');
    const hash = await hashPassword(PASSWORD);

    const created = await withTransaction(async (client) => {
        const existing = await client.query(`SELECT 1 FROM users WHERE email = 'admin@example.org'`);
        if (existing.rowCount) return false;

        const addUser = async (role, first, last, email, phone) =>
            (
                await client.query(
                    `INSERT INTO users (role, first_name, last_name, email, phone_number, password_hash, college_name, email_verified_at, admin_level)
                     VALUES ($1, $2, $3, $4, $5, $6, 'Demo College', CURRENT_TIMESTAMP, 'full') RETURNING user_id`,
                    [role, first, last, email, phone, hash]
                )
            ).rows[0].user_id;
        const admin = await addUser('admin', 'Demo', 'Admin', 'admin@example.org', null);
        const volunteers = [
            await addUser('volunteer', 'Asha', 'Demo', 'asha@example.org', '9000000001'),
            await addUser('volunteer', 'Ravi', 'Demo', 'ravi@example.org', '9000000002'),
            await addUser('volunteer', 'Meera', 'Demo', 'meera@example.org', '9000000003'),
        ];

        const addEvent = async (title, category, status, date, max) =>
            (
                await client.query(
                    `INSERT INTO events (created_by, title, description, category, status, event_date, start_time, end_time,
                                         volunteers_needed, max_volunteers, location_name, location_address)
                     VALUES ($1, $2, 'Demo event for local development.', $3, $4, $5, '10:00', '13:00', $6, $6, 'Community Hall', 'Chembur, Mumbai')
                     RETURNING event_id`,
                    [admin, title, category, status, date, max]
                )
            ).rows[0].event_id;
        const past = await addEvent('Weekend Mentorship Session', 'Teaching & Mentorship', 'published', day(-7), 10);
        for (const id of volunteers.slice(0, 2)) {
            await client.query(
                `INSERT INTO attendance (event_id, volunteer_id, status, check_in_time, check_out_time)
                 VALUES ($1, $2, 'present', $3, $4)`,
                [past, id, `${day(-7)}T10:00:00+05:30`, `${day(-7)}T13:00:00+05:30`]
            );
        }
        await client.query(`UPDATE events SET status = 'completed' WHERE event_id = $1`, [past]);

        const next = await addEvent('Community Wall Painting', 'Wall Painting', 'published', day(5), 2);
        await client.query(`INSERT INTO attendance (event_id, volunteer_id, status) VALUES ($1, $2, 'registered')`, [next, volunteers[0]]);
        await addEvent('Study Material Drive', 'Core & Planning', 'draft', day(20), 25);
        await client.query(
            `INSERT INTO tasks (created_by, assigned_to, title, description, hours_awarded, deadline)
             VALUES ($1, $2, 'Design the event poster', 'A4, two colours.', 2, $3)`,
            [admin, volunteers[1], `${day(3)}T18:00:00+05:30`]
        );
        return true;
    });
    console.log(created ? `Demo data created. Log in as admin@example.org or asha@example.org, password: ${PASSWORD}` : 'Demo data already exists.');
}

main()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
