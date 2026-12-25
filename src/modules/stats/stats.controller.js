const { sendOk } = require('../../common/http');
const service = require('./stats.service');

module.exports = {
    publicImpact: async (_req, res) =>
        sendOk(res, { message: 'Public impact statistics retrieved successfully.', data: await service.getPublicImpact() }),
    adminDashboard: async (_req, res) =>
        sendOk(res, { message: 'Admin dashboard stats retrieved successfully.', data: await service.getAdminDashboard() }),
};
