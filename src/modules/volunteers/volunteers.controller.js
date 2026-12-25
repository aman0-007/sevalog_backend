const { sendOk, paginationMeta } = require('../../common/http');
const service = require('./volunteers.service');

module.exports = {
    // Volunteer's own account
    getMyProfile: async (req, res) => sendOk(res, { data: await service.getProfile(req.user.userId) }),
    updateMyProfile: async (req, res) =>
        sendOk(res, { message: 'Profile updated successfully.', data: await service.updateProfile(req.user.userId, req.valid.body) }),
    getMyDashboard: async (req, res) => sendOk(res, { data: await service.getDashboard(req.user.userId) }),

    // Admin directory
    list: async (req, res) => {
        const { rows, total } = await service.list(req.valid.query);
        sendOk(res, { pagination: paginationMeta(total, req.valid.query), data: rows });
    },
    getDetails: async (req, res) => sendOk(res, { data: await service.getDetails(req.valid.params.id, req.user) }),
    adminUpdate: async (req, res) =>
        sendOk(res, { message: 'Volunteer updated successfully.', data: await service.adminUpdate(req.valid.params.id, req.valid.body) }),
    deactivate: async (req, res) => {
        await service.deactivate(req.valid.params.id, req.user.userId);
        sendOk(res, { message: 'Volunteer account deactivated and withdrawn from upcoming events.' });
    },
    reactivate: async (req, res) => {
        await service.reactivate(req.valid.params.id);
        sendOk(res, { message: 'Volunteer account reactivated.' });
    },
};
