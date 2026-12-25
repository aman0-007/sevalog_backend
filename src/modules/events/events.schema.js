const { z } = require('zod');
const s = require('../../common/schemas');

const STATUSES = ['draft', 'published', 'completed', 'cancelled', 'archived', 'upcoming', 'ongoing'];
const count = (name) => z.coerce.number({ error: `${name} must be a number.` }).int(`${name} must be a whole number.`).min(1, `${name} must be greater than zero.`).max(100000);
const mapsLink = s
    .clearableText('Google Maps link', 255)
    .refine((v) => !v || /^https?:\/\//i.test(v), 'Google Maps link must start with http:// or https://');

const fields = {
    title: s.requiredText('Title', 200),
    description: s.clearableText('Description', 5000),
    category: z.preprocess((v) => v || undefined, z.enum(s.EVENT_CATEGORIES, { error: `Invalid category. Must be one of: ${s.EVENT_CATEGORIES.join(', ')}` }).optional()),
    event_date: s.date('Event date'),
    start_time: s.time('Start time'),
    end_time: s.time('End time'),
    location_name: s.requiredText('Location name', 150),
    location_address: s.requiredText('Location address', 1000),
    google_maps_link: mapsLink,
    contact_person_name: s.clearableText('Contact person name', 100),
    contact_person_phone: s.clearableText('Contact person phone', 20),
    volunteers_needed: count('Volunteers needed'),
    min_volunteers: z.preprocess((v) => v || undefined, count('Minimum volunteers').optional()),
    max_volunteers: z.preprocess((v) => (v === '' || v === 0 ? null : v), count('Maximum volunteers').nullish()),
    registration_deadline: s.dateTime('Registration deadline'),
};

const create = z.object(fields);
const update = z.object(fields).partial().refine((v) => Object.values(v).some((x) => x !== undefined), 'No valid fields provided for update.');

const list = z.object({
    search: s.queryText,
    location: s.queryText,
    category: z.preprocess((v) => v || undefined, z.enum(s.EVENT_CATEGORIES, { error: 'Invalid category.' }).optional()),
    status: z.preprocess((v) => v || undefined, z.enum(STATUSES, { error: `Invalid status. Allowed values: ${STATUSES.join(', ')}` }).optional()),
    sortBy: z.enum(['created', 'date', 'volunteers', 'status']).catch('created').default('created'),
    sortOrder: z.string().optional().transform((v) => (v?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')),
    ...s.pageQuery(50, 500),
});

const publicList = z.object({
    period: z.enum(['upcoming', 'past']).catch('upcoming').default('upcoming'),
    ...s.pageQuery(10, 100),
});

module.exports = { create, update, list, publicList, idParams: s.idParams('event ID') };
