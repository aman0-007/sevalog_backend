const { sendOk } = require('../../common/http');
const service = require('./auth.service');

module.exports = {
    register: async (req, res) =>
        sendOk(res, { httpStatus: 201, message: 'Account created successfully', data: await service.register(req.valid.body) }),

    login: async (req, res) => sendOk(res, { message: 'Login successful', data: await service.login(req.valid.body) }),

    changePassword: async (req, res) =>
        sendOk(res, { message: 'Password updated successfully.', data: await service.changePassword(req.user.userId, req.valid.body) }),

    forgotPassword: async (req, res) => {
        await service.requestPasswordReset(req.valid.body);
        sendOk(res, { message: 'If an account with that email exists, a password reset link has been sent.' });
    },

    resetPassword: async (req, res) => {
        await service.resetPassword(req.valid.params, req.valid.body);
        sendOk(res, { message: 'Password has been successfully reset. You can now log in.' });
    },

    me: async (req, res) => sendOk(res, { data: await service.getCurrentUser(req.user.userId) }),
};
