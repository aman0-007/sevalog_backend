const { Client } = require('pg');
const { env } = require('../../src/config/env');

/** Create this file's test database when it does not exist yet. */
async function ensureDatabase() {
    const url = new URL(env.db.connectionString);
    const name = url.pathname.slice(1);
    if (!/test/.test(name)) throw new Error(`Refusing to use "${name}": the test database name must contain "test".`);
    url.pathname = '/postgres';
    const admin = new Client({ connectionString: url.toString() });
    await admin.connect();
    try {
        const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
        if (!exists.rowCount) await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0`);
    } finally {
        await admin.end();
    }
}

module.exports = { ensureDatabase };
