const { Pool, types } = require('pg');
const { env } = require('./env');

// Return DATE columns as 'YYYY-MM-DD' strings. A JS Date would shift the day
// whenever the server runs in a timezone other than UTC.
const PG_DATE_OID = 1082;
types.setTypeParser(PG_DATE_OID, (value) => value);

const pool = new Pool(env.db);
pool.on('error', (err) => console.error('[database] idle client error:', err.message));

/** Run `work(client)` in a transaction: commit on success, roll back on any error. */
async function withTransaction(work) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { pool, withTransaction };
