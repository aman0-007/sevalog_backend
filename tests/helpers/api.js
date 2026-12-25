/** Starts the real app on a fresh test database and offers short helpers for requests and data. */
require('./env');
const { after, before } = require('node:test');
const { Client } = require('pg');
const { env } = require('../../src/config/env');
const { ensureDatabase } = require('./database');
const { createMigrator } = require('../../src/config/migrations');
const { pool } = require('../../src/config/database');
const { hashPassword } = require('../../src/modules/auth/passwords');
const { DAY, istDate } = require('../../src/common/time');

const PASSWORD = 'correct-horse-1';
let baseUrl;
let counter = 0;

/** Always start from an empty schema with all migrations applied. */
async function prepareDatabase() {
    await ensureDatabase();
    const client = new Client(env.db);
    await client.connect();
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await createMigrator(client, { log: () => {} }).up();
    await client.end();
}

/** Call once at the top of an integration test file. */
function useApi() {
    let server;
    before(async () => {
        await prepareDatabase();
        const app = require('../../src/app');
        server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });
    after(async () => {
        server?.closeAllConnections();
        server?.close();
        await pool.end();
    });
}

async function request(method, path, { token, body, headers } = {}) {
    const res = await fetch(baseUrl + path, {
        method,
        redirect: 'manual',
        headers: {
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const isJson = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, headers: res.headers, body: isJson ? await res.json() : await res.text() };
}

const unique = (prefix) => `${prefix}${(counter += 1)}`;

async function createVolunteer({ verified = true, ...overrides } = {}) {
    const res = await request('POST', '/api/auth/register', {
        body: { firstName: 'Asha', lastName: 'Rao', email: `${unique('volunteer')}@example.org`, password: PASSWORD, collegeName: 'Test College', ...overrides },
    });
    if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
    if (verified) await pool.query('UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE user_id = $1', [res.body.data.user.userId]);
    return { ...res.body.data.user, token: res.body.data.token };
}

async function createAdmin({ level = 'full' } = {}) {
    const email = `${unique('admin')}@example.org`;
    await pool.query(`INSERT INTO users (role, first_name, last_name, email, password_hash, profession, admin_level) VALUES ('admin', 'Test', 'Admin', $1, $2, 'Admin', $3)`, [
        email,
        await hashPassword(PASSWORD),
        level,
    ]);
    const res = await request('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
    return { ...res.body.data.user, token: res.body.data.token };
}

const inDays = (days) => istDate(new Date(Date.now() + days * DAY));

const eventInput = (overrides = {}) => ({
    title: 'Beach Cleanup', event_date: inDays(3), start_time: '10:00', end_time: '13:00',
    location_name: 'Beach', location_address: 'Chembur, Mumbai', volunteers_needed: 1, ...overrides,
});

async function createEvent(admin, overrides, { publish = true } = {}) {
    const res = await request('POST', '/api/admin/events', { token: admin.token, body: eventInput(overrides) });
    if (res.status !== 201) throw new Error(`create event failed: ${JSON.stringify(res.body)}`);
    const id = res.body.data.event_id;
    if (publish) await request('POST', `/api/admin/events/${id}/publish`, { token: admin.token });
    return id;
}

/** Move an event in time directly in the database, e.g. to a day in the past. */
const moveEvent = (id, { date, start = '10:00', end = '13:00' }) =>
    pool.query('UPDATE events SET event_date = $2, start_time = $3, end_time = $4, registration_deadline = NULL WHERE event_id = $1', [id, date, start, end]);

const signUp = (volunteer, eventId) => request('POST', `/api/volunteer/events/${eventId}/register`, { token: volunteer.token });

module.exports = { PASSWORD, pool, useApi, request, createVolunteer, createAdmin, createEvent, eventInput, moveEvent, signUp, inDays };
