const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
require('../helpers/env');
const { Client } = require('pg');
const { env } = require('../../src/config/env');
const { ensureDatabase } = require('../helpers/database');
const { loadMigrations, createMigrator } = require('../../src/config/migrations');

const SCHEMA = 'migrations_test';
const all = loadMigrations();
let client;
const migrator = (migrations = all) => createMigrator(client, { migrations, log: () => {} });

/** Everything that defines the schema, as comparable text. */
async function snapshot() {
    const { rows } = await client.query(`
        SELECT 'column ' || table_name || '.' || column_name || ' ' || data_type || COALESCE(numeric_precision::text, '') || COALESCE(column_default, '') AS item
        FROM information_schema.columns WHERE table_schema = '${SCHEMA}' AND table_name <> 'schema_migrations'
        UNION ALL SELECT 'index ' || indexdef FROM pg_indexes WHERE schemaname = '${SCHEMA}' AND tablename <> 'schema_migrations'
        UNION ALL SELECT 'trigger ' || pg_get_triggerdef(t.oid) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
            WHERE c.relnamespace = '${SCHEMA}'::regnamespace AND NOT t.tgisinternal
        UNION ALL SELECT 'constraint ' || conrelid::regclass || ' ' || pg_get_constraintdef(oid) FROM pg_constraint
            WHERE connamespace = '${SCHEMA}'::regnamespace AND conrelid <> COALESCE(to_regclass('schema_migrations'), 0)
        UNION ALL SELECT 'function ' || regexp_replace(pg_get_functiondef(oid), '\\s+', ' ', 'g') FROM pg_proc WHERE pronamespace = '${SCHEMA}'::regnamespace
            AND prolang <> (SELECT oid FROM pg_language WHERE lanname = 'c') -- pgcrypto stays installed
        UNION ALL SELECT 'view ' || viewname || definition FROM pg_views WHERE schemaname = '${SCHEMA}'
        UNION ALL SELECT 'type ' || typname FROM pg_type WHERE typnamespace = '${SCHEMA}'::regnamespace AND typtype = 'e'
        ORDER BY 1`);
    return rows.map((r) => r.item);
}

before(async () => {
    await ensureDatabase();
    client = new Client(env.db);
    await client.connect();
});
beforeEach(() => client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}; SET search_path TO ${SCHEMA}`));
after(async () => {
    await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await client.end();
});

test('every down migration restores exactly the schema from before its up migration', async () => {
    const before = [await snapshot()];
    for (const _ of all) {
        await migrator().up(1);
        before.push(await snapshot());
    }
    for (let i = all.length - 1; i >= 0; i -= 1) {
        await migrator().down(1);
        assert.deepEqual(await snapshot(), before[i], `after reverting ${all[i].id}`);
    }
    await migrator().up();
    assert.deepEqual(await snapshot(), before.at(-1));
});

test('an existing database is refused until it is adopted with baseline', async () => {
    await client.query(all[0].up);
    await client.query(all[1].up);
    await assert.rejects(migrator().up(), /baseline 2/);
    await migrator().baseline(2);
    assert.equal((await migrator().up()).length, all.length - 2);
    assert.ok((await migrator().status()).every((m) => m.appliedAt));
});

test('data of an existing database is upgraded', async () => {
    await client.query(all[0].up);
    await client.query(all[1].up);
    await client.query(`
        INSERT INTO users (user_id, first_name, last_name, email, password_hash, profession)
            SELECT ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'V', n::text, n || '@example.org', 'x', 'x' FROM generate_series(1, 2) n;
        INSERT INTO users (role, first_name, last_name, email, password_hash, profession) VALUES ('admin', 'A', 'A', 'admin@example.org', 'x', 'x');
        INSERT INTO events (event_id, title, status, event_date, start_time, end_time, volunteers_needed, location_name, location_address, registration_deadline)
            VALUES ('00000000-0000-4000-8000-0000000000e1', 'A & B', 'published', '2026-01-10', '10:00', '12:00', 5, 'x', 'x', '2026-01-10T12:00:00Z');
        INSERT INTO attendance (event_id, volunteer_id, status, check_in_time, check_out_time)
            SELECT '00000000-0000-4000-8000-0000000000e1', user_id, 'present', '2026-01-10T10:00+05:30', '2026-01-10T12:00+05:30' FROM users WHERE role = 'volunteer';
        UPDATE events SET status = 'completed';
        UPDATE events SET status = 'archived';
        INSERT INTO event_timeline (event_id, action) SELECT event_id, 'Event Completed' FROM events;
        UPDATE attendance SET status = 'absent' WHERE volunteer_id::text LIKE '%2'`);
    await migrator().baseline(2);
    await migrator().up();
    const event = (await client.query('SELECT completed_at, registration_deadline FROM events')).rows[0];
    assert.ok(event.completed_at);
    assert.equal(event.registration_deadline.toISOString(), '2026-01-10T06:30:00.000Z');
    // Nobody is locked out: old accounts count as confirmed, and old admins keep all rights
    const users = await client.query('SELECT role, admin_level, email_verified_at IS NOT NULL AS verified FROM users ORDER BY role, email');
    assert.ok(users.rows.every((u) => u.verified));
    assert.equal(users.rows.find((u) => u.role === 'admin').admin_level, 'full');
    const { rows } = await client.query('SELECT revoked_at IS NOT NULL AS revoked, description FROM certificates ORDER BY user_id');
    assert.deepEqual(rows.map((r) => r.revoked), [false, true]);
    assert.ok(rows[0].description.includes('A &amp; B<'));
});

test('a failing migration leaves nothing behind, and edited files are detected', async () => {
    const broken = [all[0], { version: 2, id: '0002_broken', up: 'CREATE TABLE half (id int); SELECT nope;', down: '' }];
    await assert.rejects(migrator(broken).up(), /0002_broken \(up\) failed and was rolled back/);
    assert.equal((await client.query(`SELECT to_regclass('half') AS t`)).rows[0].t, null);
    assert.equal((await migrator().status()).filter((m) => m.appliedAt).length, 1);
    await assert.rejects(migrator([{ ...all[0], up: `${all[0].up} -- edited` }]).up(), /edited after it was applied/);
});
