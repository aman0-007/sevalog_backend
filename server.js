const { env } = require('./src/config/env');
const { pool } = require('./src/config/database');
const app = require('./src/app');

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
    // Without a database the API cannot do anything useful, so do not start.
    await pool.query('SELECT 1');
    const server = app.listen(env.port, '0.0.0.0', () => console.log(`[server] listening on port ${env.port} (${env.nodeEnv})`));

    const shutdown = (signal) => {
        console.log(`[server] ${signal} received, shutting down`);
        setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
        server.close(async () => {
            await pool.end();
            process.exit(0);
        });
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
}

start().catch((err) => {
    console.error('[server] could not start:', err.message);
    process.exit(1);
});
