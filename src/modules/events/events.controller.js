const { sendOk, paginationMeta } = require('../../common/http');
const service = require('./events.service');

const lifecycle = (action, message) => async (req, res) =>
    sendOk(res, { message, data: await service[action](req.valid.params.id, req.user.userId) });

module.exports = {
    // Admin
    create: async (req, res) =>
        sendOk(res, { httpStatus: 201, message: 'Event created successfully.', data: await service.create(req.valid.body, req.user.userId) }),
    update: async (req, res) =>
        sendOk(res, { message: 'Event updated successfully.', data: await service.update(req.valid.params.id, req.valid.body, req.user.userId) }),
    publish: lifecycle('publish', 'Event published successfully.'),
    complete: lifecycle('complete', 'Event completed successfully.'),
    cancel: lifecycle('cancel', 'Event cancelled successfully.'),
    archive: lifecycle('archive', 'Event archived successfully.'),
    remove: lifecycle('remove', 'Event successfully removed from active system.'),
    createQrToken: async (req, res) =>
        sendOk(res, { data: await service.createQrToken(req.valid.params.id, req.valid.query.type, req.user.userId) }),
    listForAdmin: async (req, res) => {
        const { rows, total } = await service.listForAdmin(req.valid.query);
        sendOk(res, { pagination: paginationMeta(total, req.valid.query), data: rows });
    },
    getForAdmin: async (req, res) => sendOk(res, { data: await service.getForAdmin(req.valid.params.id) }),

    // Volunteer
    listForVolunteer: async (req, res) => {
        const events = await service.listForVolunteer(req.user.userId);
        sendOk(res, { count: events.length, data: events });
    },

    // Public
    getLatestPublic: async (_req, res) => {
        const event = await service.getLatestPublic();
        sendOk(res, { ...(event ? {} : { message: 'No upcoming events scheduled right now.' }), data: event });
    },
    listPublic: async (req, res) => {
        const { rows, total } = await service.listPublic(req.valid.query);
        sendOk(res, { pagination: paginationMeta(total, req.valid.query), data: rows });
    },
    getPublic: async (req, res) => sendOk(res, { data: await service.getPublic(req.valid.params.id) }),
};
