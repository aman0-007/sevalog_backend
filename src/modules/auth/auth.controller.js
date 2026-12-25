const { sendOk } = require('../../common/http');
const { setSessionCookie, clearSessionCookie } = require('../../common/cookies');
const service = require('./auth.service');
const { sessionExpiry } = require('./tokens');

/** The website uses the cookie; other API clients use the token in the answer. */
function sendSession(res, options) {
    setSessionCookie(res, options.data.token, sessionExpiry(options.data.token));
    sendOk(res, options);
}

module.exports = {
    register: async (req, res) =>
        sendSession(res, { httpStatus: 201, message: 'Account created successfully', data: await service.register(req.valid.body) }),

    login: async (req, res) => sendSession(res, { message: 'Login successful', data: await service.login(req.valid.body) }),

    logout: (_req, res) => {
        clearSessionCookie(res);
        sendOk(res, { message: 'Signed out.' });
    },

    verifyEmail: async (req, res) => {
        await service.confirmEmail(req.valid.body);
        sendOk(res, { message: 'Your email address is confirmed.' });
    },

    resendVerification: async (req, res) => {
        await service.resendVerification(req.user.userId);
        sendOk(res, { message: 'We sent you a new confirmation link. Please check your inbox and spam folder.' });
    },

    changePassword: async (req, res) =>
        sendSession(res, { message: 'Password updated successfully.', data: await service.changePassword(req.user.userId, req.valid.body) }),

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
