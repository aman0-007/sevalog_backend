const { sendOk, paginationMeta } = require('../../common/http');
const service = require('./tasks.service');

module.exports = {
    // Admin
    create: async (req, res) =>
        sendOk(res, { httpStatus: 201, message: 'Task created successfully.', data: await service.create(req.valid.body, req.user.userId) }),
    update: async (req, res) =>
        sendOk(res, { message: 'Task updated successfully.', data: await service.update(req.valid.params.id, req.valid.body, req.user.userId) }),
    changeStatus: async (req, res) =>
        sendOk(res, {
            message: `Task marked as ${req.valid.body.status}.`,
            data: await service.changeStatus(req.valid.params.id, req.valid.body, req.user.userId),
        }),
    remove: async (req, res) => {
        await service.remove(req.valid.params.id, req.user.userId);
        sendOk(res, { message: 'Task deleted successfully.' });
    },
    list: async (req, res) => {
        const { rows, total } = await service.list(req.valid.query);
        sendOk(res, { pagination: paginationMeta(total, req.valid.query), data: rows });
    },
    listAssignableAdmins: async (_req, res) => sendOk(res, { data: await service.listAssignableAdmins() }),
    getForAdmin: async (req, res) => sendOk(res, { data: await service.getForAdmin(req.valid.params.id, req.user.userId) }),

    // Assignee (volunteer or admin)
    updateProgress: async (req, res) =>
        sendOk(res, { message: 'Task updated successfully.', data: await service.updateProgress(req.valid.params.id, req.valid.body, req.user.userId) }),

    // Volunteer
    listForVolunteer: async (req, res) => sendOk(res, { data: await service.listForVolunteer(req.user.userId, req.valid.query) }),
    getForVolunteer: async (req, res) => sendOk(res, { data: await service.getForVolunteer(req.valid.params.id, req.user.userId) }),
};
