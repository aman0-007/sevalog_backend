/** Test configuration. Must be loaded before anything that reads src/config/env.js. */
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-0123456789';
process.env.FRONTEND_URL = 'http://frontend.test';
process.env.EMAIL_USER = '';
process.env.EMAIL_PASSWORD = '';
process.env.LOGIN_MAX_FAILURES = '3';

// Every test file gets its own database, so the files can run at the same time.
const url = new URL(process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/sevalog_test');
url.pathname += `_${path.basename(process.argv[1] || 'repl').replace(/\.test\.js$/, '').replace(/\W/g, '_')}`;
process.env.DATABASE_URL = url.toString();
