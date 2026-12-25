/**
 * Migration engine used by scripts/migrate.js and the tests.
 *
 * migrations/NNNN_name.up.sql and NNNN_name.down.sql are plain SQL. Each one runs in
 * its own transaction together with its row in schema_migrations, so it is applied
 * completely or not at all.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations');
const FILE_NAME = /^(\d{4})_([a-z0-9_]+)\.(up|down)\.sql$/;
const LOCK_ID = 712_026_001;

// Windows checkouts may use CRLF; that must not count as a change.
const checksum = (sql) => crypto.createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');

/** All migrations on disk, oldest first. Throws when a file is misnamed, missing or duplicated. */
function loadMigrations(dir = MIGRATIONS_DIR) {
    const byVersion = new Map();
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
        const match = FILE_NAME.exec(file);
        if (!match) throw new Error(`Bad migration file name: ${file} (expected 0001_some_name.up.sql)`);
        const [, digits, name, direction] = match;
        const version = Number(digits);
        const migration = byVersion.get(version) || { version, id: `${digits}_${name}` };
        if (migration.id !== `${digits}_${name}`) throw new Error(`Two migrations share the number ${digits}.`);
        migration[direction] = fs.readFileSync(path.join(dir, file), 'utf8');
        byVersion.set(version, migration);
    }
    const migrations = [...byVersion.values()];
    for (const m of migrations) {
        if (m.up === undefined || m.down === undefined) throw new Error(`${m.id} needs both an up and a down file.`);
    }
    return migrations;
}

function createMigrator(client, { migrations = loadMigrations(), log = console.log } = {}) {
    const tableExists = async (name) => (await client.query('SELECT to_regclass($1) IS NOT NULL AS found', [name])).rows[0].found;

    const applied = async () =>
        (await tableExists('schema_migrations'))
            ? (await client.query('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version')).rows
            : [];

    const ensureTable = () =>
        client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name VARCHAR(200) NOT NULL,
            checksum CHAR(64),
            applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`);

    const record = (m) =>
        client.query('INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)', [m.version, m.id, checksum(m.up)]);

    /** Two deployments at the same time: the second one waits and then finds nothing to do. */
    async function locked(work) {
        await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
        try {
            return await work();
        } finally {
            await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
        }
    }

    async function inTransaction(migration, direction, work) {
        await client.query('BEGIN');
        try {
            await work();
            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            error.message = `${migration.id} (${direction}) failed and was rolled back: ${error.message}`;
            throw error;
        }
    }

    async function assertAdopted(done) {
        if (!done.length && (await tableExists('users'))) {
            throw new Error(
                'This database already has tables but no migration history. If it was created with the old SQL files, ' +
                    'run "baseline 2" once (it changes no data) and then "up" again.'
            );
        }
    }

    function assertUnchanged(done) {
        for (const row of done) {
            const file = migrations.find((m) => m.version === row.version);
            if (!file) throw new Error(`Migration ${row.name} was applied but its file is missing.`);
            if (row.checksum && row.checksum !== checksum(file.up)) {
                throw new Error(`${file.id}.up.sql was edited after it was applied. Restore it and add a new migration instead.`);
            }
        }
    }

    const up = (steps = Infinity) =>
        locked(async () => {
            const done = await applied();
            await assertAdopted(done);
            assertUnchanged(done);
            await ensureTable();
            const pending = migrations.filter((m) => !done.some((row) => row.version === m.version)).slice(0, steps);
            for (const m of pending) {
                await inTransaction(m, 'up', async () => {
                    await client.query(m.up);
                    await record(m);
                });
                log(`applied   ${m.id}`);
            }
            if (!pending.length) log('Nothing to apply, the database is up to date.');
            return pending.map((m) => m.id);
        });

    const down = (steps = 1) =>
        locked(async () => {
            const done = (await applied()).reverse().slice(0, steps);
            for (const row of done) {
                const m = migrations.find((x) => x.version === row.version);
                if (!m) throw new Error(`Cannot roll back ${row.name}: its file is missing.`);
                await inTransaction(m, 'down', async () => {
                    await client.query(m.down);
                    await client.query('DELETE FROM schema_migrations WHERE version = $1', [m.version]);
                });
                log(`reverted  ${m.id}`);
            }
            if (!done.length) log('Nothing to revert.');
            return done.map((row) => row.name);
        });

    /** Record migrations as applied without running them, for a database that already has them. */
    const baseline = (version) =>
        locked(async () => {
            if ((await applied()).length) throw new Error('This database already has a migration history.');
            if (!(await tableExists('users'))) throw new Error('This database is empty. Run "up" instead.');
            const covered = migrations.filter((m) => m.version <= version);
            if (!covered.length || covered.at(-1).version !== version) throw new Error(`There is no migration number ${version}.`);
            await ensureTable();
            for (const m of covered) {
                await record(m);
                log(`recorded  ${m.id}`);
            }
        });

    const status = async () => {
        const done = await applied();
        return migrations.map((m) => ({ id: m.id, appliedAt: done.find((row) => row.version === m.version)?.applied_at || null }));
    };

    return { up, down, baseline, status };
}

module.exports = { MIGRATIONS_DIR, loadMigrations, createMigrator };
