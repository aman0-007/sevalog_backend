const { z } = require('zod');
const s = require('../../common/schemas');

const STATUSES = ['assigned', 'in_progress', 'pending_verification', 'completed', 'cancelled'];
const optionalId = (name) => z.preprocess((v) => (v === '' ? null : v), s.uuid(name).nullish());
const optionalQuery = (schema) => z.preprocess((v) => v || undefined, schema.optional());

const fields = {
    title: s.requiredText('Title', 200),
    description: s.clearableText('Description', 5000),
    assigned_to: s.uuid('assignee ID'),
    event_id: optionalId('event ID'),
    deadline: s.dateTime('Deadline'),
    is_public: z.boolean({ error: 'is_public must be true or false.' }).optional(),
    hours_awarded: s.hours('Hours', 500).nullish(),
};

const create = z.object(fields);
const update = z.object(fields).partial().refine((v) => Object.values(v).some((x) => x !== undefined), 'No valid fields provided for update.');

const changeStatus = z.object({
    status: z.enum(STATUSES, { error: 'Invalid status.' }),
    admin_remarks: s.clearableText('Remarks', 2000),
    hours_awarded: s.hours('Hours awarded', 500).nullish(),
});

const progress = z.object({
    status: z.enum(['in_progress', 'pending_verification'], { error: "You can only mark tasks as 'in_progress' or 'pending_verification'." }),
    volunteer_remarks: s.clearableText('Remarks', 2000),
});

const list = z.object({
    event_id: optionalQuery(s.uuid('event ID')),
    status: optionalQuery(z.enum(STATUSES, { error: 'Invalid status.' })),
    assigned_to: optionalQuery(s.uuid('assignee ID')),
    ...s.pageQuery(50, 500),
});

module.exports = { create, update, changeStatus, progress, list, myList: z.object(s.pageQuery(50, 500)), idParams: s.idParams('task ID') };
