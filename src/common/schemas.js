/** Reusable zod building blocks shared by every module. */
const { z } = require('zod');
const { parseIstDateTime } = require('./time');

const EVENT_CATEGORIES = [
    'Teaching & Mentorship',
    'Tech & Development',
    'Media & Photography',
    'Content & Design',
    'Wall Painting',
    'Core & Planning',
    'Other',
];

const MIN_PASSWORD_LENGTH = 8;
const label = (name) => (issue) => (issue.input === undefined || issue.input === null ? `${name} is required.` : `${name} is invalid.`);

const uuid = (name = 'ID') => z.guid(`Invalid ${name} format.`);
const requiredText = (name, max) =>
    z.string({ error: label(name) }).trim().min(1, `${name} is required.`).max(max, `${name} must be at most ${max} characters.`);

/** Optional text: undefined = leave unchanged, '' or null = clear. */
const clearableText = (name, max) =>
    z
        .string({ error: label(name) })
        .trim()
        .max(max, `${name} must be at most ${max} characters.`)
        .nullish()
        .transform((v) => (v === '' ? null : v));

const email = z
    .string({ error: label('Email') })
    .trim()
    .toLowerCase()
    .max(255, 'Email must be at most 255 characters.')
    .pipe(z.email('Please enter a valid email address.'));

const phone = z
    .string({ error: label('Phone number') })
    .trim()
    .regex(/^\+?[0-9][0-9 -]{8,18}$/, 'Please enter a valid phone number.');

const newPassword = z
    .string({ error: label('Password') })
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`)
    // bcrypt silently ignores everything after 72 bytes
    .refine((v) => Buffer.byteLength(v) <= 72, 'Password must be at most 72 characters long.');

const date = (name) =>
    z
        .string({ error: label(name) })
        .transform((v) => v.slice(0, 10))
        .pipe(z.iso.date(`${name} must be a valid date (YYYY-MM-DD).`));

const time = (name) =>
    z.string({ error: label(name) }).regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, `${name} must be a valid time (HH:MM).`);

/** Timestamp. A value without an offset is treated as India time. '' or null clears it. */
const dateTime = (name) =>
    z
        .string({ error: label(name) })
        .nullish()
        .transform((v, ctx) => {
            if (v === undefined) return undefined;
            if (v === null || v.trim() === '') return null;
            const parsed = parseIstDateTime(v);
            if (!parsed) {
                ctx.addIssue({ code: 'custom', message: `${name} must be a valid date and time.` });
                return z.NEVER;
            }
            return parsed;
        });

const hours = (name, max) =>
    z.coerce.number({ error: `${name} must be a number.` }).min(0, `${name} cannot be negative.`).max(max, `${name} cannot exceed ${max}.`);

const queryText = z.string().trim().max(200).optional().transform((v) => v || undefined);

/** limit/offset are clamped instead of rejected, so old clients keep working. */
const pageQuery = (defaultLimit = 50, maxLimit = 200) => ({
    limit: z.coerce.number().int().catch(defaultLimit).default(defaultLimit).transform((v) => (v < 1 ? defaultLimit : Math.min(v, maxLimit))),
    offset: z.coerce.number().int().min(0).catch(0).default(0),
});

const idParams = (name) => z.object({ id: uuid(name) });

module.exports = {
    EVENT_CATEGORIES, MIN_PASSWORD_LENGTH,
    uuid, requiredText, clearableText, email, phone, newPassword, date, time, dateTime, hours, queryText, pageQuery, idParams,
};
