/** Database settings only, so migrations can run without the settings of the API (JWT secret, URLs). */
require('dotenv').config({ quiet: true });
const { z } = require('zod');

/** An empty value in .env counts as "not set". */
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema);
const flag = (fallback) => optional(z.enum(['true', 'false']).default(String(fallback))).transform((v) => v === 'true');

function parseEnv(schema, source) {
    const result = schema.safeParse(source);
    if (result.success) return result.data;
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
}

const schema = z
    .object({
        DATABASE_URL: optional(z.string().optional()),
        DB_HOST: optional(z.string().optional()),
        DB_PORT: optional(z.coerce.number().int().default(5432)),
        DB_NAME: optional(z.string().optional()),
        DB_USER: optional(z.string().optional()),
        DB_PASSWORD: optional(z.string().optional()),
        DB_SSL: flag(false),
        DB_SSL_REJECT_UNAUTHORIZED: flag(true),
        DB_POOL_MAX: optional(z.coerce.number().int().positive().default(10)),
    })
    .refine((v) => v.DATABASE_URL || (v.DB_HOST && v.DB_NAME && v.DB_USER), {
        message: 'set DATABASE_URL, or DB_HOST, DB_NAME and DB_USER',
        path: ['DATABASE_URL'],
    });

/** Options for pg.Pool or pg.Client. */
function loadDatabaseConfig(source = process.env) {
    const e = parseEnv(schema, source);
    return {
        ...(e.DATABASE_URL
            ? { connectionString: e.DATABASE_URL }
            : { host: e.DB_HOST, port: e.DB_PORT, database: e.DB_NAME, user: e.DB_USER, password: e.DB_PASSWORD }),
        ...(e.DB_SSL ? { ssl: { rejectUnauthorized: e.DB_SSL_REJECT_UNAUTHORIZED } } : {}),
        max: e.DB_POOL_MAX,
        connectionTimeoutMillis: 5000,
    };
}

module.exports = { loadDatabaseConfig, optional, parseEnv };
