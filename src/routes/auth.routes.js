const { Router } = require('express');
const { validate } = require('../middlewares/validate');
const { authenticate } = require('../middlewares/authenticate');
const limits = require('../middlewares/rateLimit');
const auth = require('../modules/auth/auth.controller');
const schema = require('../modules/auth/auth.schema');

const router = Router();

router.post('/register', limits.registerLimiter, validate({ body: schema.register }), auth.register);
router.post('/login', limits.loginIpLimiter, limits.loginLimiter, validate({ body: schema.login }), auth.login);
router.post('/forgot-password', limits.passwordResetIpLimiter, limits.passwordResetLimiter, validate({ body: schema.forgotPassword }), auth.forgotPassword);
router.post('/reset-password/:userId/:token', limits.passwordResetIpLimiter, validate({ params: schema.resetParams, body: schema.resetPassword }), auth.resetPassword);

router.post('/logout', auth.logout);
router.post('/verify-email', limits.verifyEmailLimiter, validate({ body: schema.verifyEmail }), auth.verifyEmail);
router.post('/resend-verification', authenticate, limits.resendVerificationLimiter, auth.resendVerification);

router.get('/me', authenticate, auth.me);
router.put('/change-password', authenticate, validate({ body: schema.changePassword }), auth.changePassword);

module.exports = router;
