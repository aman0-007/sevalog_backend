const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../helpers/env');
const { loadEnv } = require('../../src/config/env');

const valid = { DATABASE_URL: 'postgres://x/y', JWT_SECRET: 'a'.repeat(32), FRONTEND_URL: 'https://app.example.org/' };

test('accepts a minimal configuration and fills in defaults', () => {
    const env = loadEnv({ ...valid, NODE_ENV: 'production', PORT: '' });
    assert.equal(env.port, 5000);
    assert.equal(env.frontendUrl, 'https://app.example.org');
    assert.deepEqual(env.corsOrigins, ['https://app.example.org']);
});

test('rejects missing, short and publicly known JWT secrets', () => {
    for (const secret of [undefined, '', 'short', 'your_jwt_secret']) {
        assert.throws(() => loadEnv({ ...valid, JWT_SECRET: secret }), /JWT_SECRET/);
    }
});

test('requires FRONTEND_URL in production and a database everywhere', () => {
    assert.throws(() => loadEnv({ ...valid, NODE_ENV: 'production', FRONTEND_URL: '' }), /FRONTEND_URL/);
    assert.throws(() => loadEnv({ ...valid, DATABASE_URL: '' }), /DATABASE_URL/);
});
