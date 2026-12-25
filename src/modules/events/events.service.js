const { pool, withTransaction } = require('../../config/database');
const { badRequest, notFound } = require('../../common/errors');
const { splitCount } = require('../../common/http');
const repository = require('./events.repository');
const timeline = require('./timeline.repository');
const rules = require('./events.rules');
const attendance = require('../attendance/attendance.repository');
const { promoteWaitlist } = require('../attendance/waitlist');
const { signQrToken } = require('../auth/tokens');

const { ACTIONS } = timeline;
const QR_REFRESH_MS = 25_000;

const withRegistrationStatus = (event) => {
    const message = rules.registrationStatus(event);
    return { ...event, registration_status_message: message, is_full: message === 'Full' };
};

const create = (fields, adminId) => {
    const event = { ...fields, category: fields.category || 'Other', min_volunteers: fields.min_volunteers ?? 1 };
    rules.assertValidEvent(event);
    return withTransaction(async (client) => {
        const created = await repository.insert(client, event, adminId);
        await timeline.log(client, created.event_id, adminId, ACTIONS.created);
        return created;
    });
};

const update = (eventId, changes, adminId) =>
    withTransaction(async (client) => {
        const current = await repository.lock(client, eventId);
        if (!current) throw notFound('Event not found.');
        if (!['draft', 'published'].includes(current.status)) throw badRequest('Cannot edit completed, cancelled, or archived events.');

        const defined = Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined));
        const merged = { ...current, ...defined };
        rules.assertValidEvent(merged, { mustBeInFuture: merged.event_date !== current.event_date });
        const registered = await repository.countRegistered(client, eventId);
        if (merged.max_volunteers != null && merged.max_volunteers < registered) {
            throw badRequest(`Maximum volunteers cannot be lower than the ${registered} already registered.`);
        }

        const updated = await repository.update(client, eventId, defined);
        await timeline.log(client, eventId, adminId, ACTIONS.updated);
        await promoteWaitlist(client, eventId);
        return updated;
    });

/** Shared flow of every status change: lock, check, apply side effects, save, log. */
const transition = ({ from, to, error, action, before }) => (eventId, adminId) =>
    withTransaction(async (client) => {
        const event = await repository.lock(client, eventId);
        if (!event) throw notFound('Event not found.');
        if (!from.includes(event.status)) throw badRequest(error, 'INVALID_EVENT_STATUS');
        const extra = before ? await before(client, event, adminId) : {};
        const updated = await repository.update(client, eventId, { status: to, ...extra });
        await timeline.log(client, eventId, adminId, action);
        return updated;
    });

const publish = transition({
    from: ['draft'], to: 'published', error: 'Only Draft events can be published.', action: ACTIONS.published,
    before: async (_client, event) => {
        if (new Date() >= event.starts_at) throw badRequest('This event has already started. Change its date before publishing.');
        return { registration_open: true };
    },
});

const complete = transition({
    from: ['published'], to: 'completed', error: 'Only published events can be completed.', action: ACTIONS.completed,
    before: async (client, event) => {
        if (new Date() < event.ends_at) throw badRequest('The event cannot be completed before its scheduled end time.');
        await attendance.setStatusForEvent(client, event.event_id, ['registered'], 'absent');
        await attendance.setStatusForEvent(client, event.event_id, ['waitlisted'], 'withdrawn');
        await attendance.checkOutRemaining(client, event.event_id, event.ends_at);
        return { registration_open: false };
    },
});

const cancel = transition({
    from: ['draft', 'published'], to: 'cancelled', error: 'Only Draft or Published events can be cancelled.', action: ACTIONS.cancelled,
    before: async (client, event) => {
        await attendance.setStatusForEvent(client, event.event_id, ['registered', 'waitlisted', 'absent'], 'withdrawn');
        await attendance.checkOutRemaining(client, event.event_id, new Date());
        return { registration_open: false };
    },
});

const archive = transition({
    from: ['completed', 'cancelled'], to: 'archived', error: 'Only completed or cancelled events can be archived.', action: ACTIONS.archived,
});

/** Soft delete: the row stays for history and certificates. */
const remove = (eventId, adminId) =>
    withTransaction(async (client) => {
        const event = await repository.lock(client, eventId);
        if (!event) throw notFound('Event not found or already deleted.');
        const isOpen = ['draft', 'published'].includes(event.status);
        if (isOpen) await attendance.setStatusForEvent(client, eventId, ['registered', 'waitlisted', 'absent'], 'withdrawn');
        const updated = await repository.update(client, eventId, {
            is_deleted: true, deleted_at: new Date(), deleted_by: adminId, status: isOpen ? 'cancelled' : undefined,
        });
        await timeline.log(client, eventId, adminId, ACTIONS.deleted);
        return updated;
    });

const createQrToken = (eventId, type, adminId) =>
    withTransaction(async (client) => {
        const event = await repository.lock(client, eventId);
        if (!event) throw notFound('Event not found.');
        rules.assertQrWindow(event, type);
        await timeline.logHourly(client, eventId, adminId, type === 'checkin' ? ACTIONS.checkinQr : ACTIONS.checkoutQr);
        return { type, token: signQrToken(eventId, type), refreshIntervalMs: QR_REFRESH_MS };
    });

const listForAdmin = async (filters) => splitCount(await repository.listForAdmin(pool, filters));

async function getForAdmin(eventId) {
    const event = await repository.findForAdmin(pool, eventId);
    if (!event) throw notFound('Event not found.');
    const [roster, log] = await Promise.all([attendance.roster(pool, eventId), timeline.listForEvent(pool, eventId)]);
    return { ...event, roster, timeline: log };
}

const listForVolunteer = (userId) => repository.listForVolunteer(pool, userId);

async function getLatestPublic() {
    const event = await repository.findLatestPublic(pool);
    return event ? withRegistrationStatus(event) : null;
}

async function listPublic(filters) {
    const { rows, total } = splitCount(await repository.listPublic(pool, filters));
    return { rows: rows.map(withRegistrationStatus), total };
}

async function getPublic(eventId) {
    const event = await repository.findPublic(pool, eventId);
    if (!event) throw notFound('Event not found or unavailable.');
    return withRegistrationStatus(event);
}

module.exports = {
    create, update, publish, complete, cancel, archive, remove, createQrToken,
    listForAdmin, getForAdmin, listForVolunteer, getLatestPublic, listPublic, getPublic,
};
