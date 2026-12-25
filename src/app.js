const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');

const { env } = require('./config/env');
const { pool } = require('./config/database');
const { loadOpenApi } = require('./config/openapi');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const GALLERY_UPLOAD = '/api/admin/gallery';

const app = express();
app.set('trust proxy', /^\d+$/.test(env.trustProxy) ? Number(env.trustProxy) : env.trustProxy);

// The API only serves JSON and the documentation page, which needs inline scripts.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: env.corsOrigins, credentials: true, maxAge: 600 }));

if (env.nodeEnv !== 'test') {
    // Reset links carry a one-time token in the path: keep it out of the logs.
    morgan.token('safe-url', (req) => req.originalUrl.replace(/(\/reset-password\/)[^?]+/, '$1[redacted]'));
    app.use(morgan(':remote-addr :method :safe-url :status :response-time ms'));
}

const parseJson = express.json({ limit: '100kb' });
app.use((req, res, next) => (req.path === GALLERY_UPLOAD ? next() : parseJson(req, res, next)));

// Health: "health" = the process runs, "ready" = it can also reach the database.
app.get(['/api/health', '/health'], (_req, res) => res.json({ status: 'UP', timestamp: new Date() }));
app.get(['/api/ready', '/ready'], async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'READY', timestamp: new Date() });
});

const openApi = loadOpenApi();
app.get('/api/openapi.json', (_req, res) => res.json(openApi));
app.use(['/api/api-docs', '/api-docs'], swaggerUi.serve, swaggerUi.setup(openApi, { explorer: true }));
app.get(['/', '/api'], (_req, res) => res.redirect('/api/api-docs'));

app.use('/api/public', require('./routes/public.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/volunteer', require('./routes/volunteer.routes'));
app.use('/api/admin', require('./routes/admin.routes'));

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
