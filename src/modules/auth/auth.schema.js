const { z } = require('zod');
const s = require('../../common/schemas');
const { profileFields } = require('../volunteers/volunteers.schema');

const password = z.string({ error: 'Password is required.' }).min(1, 'Password is required.');

const register = z
    .object({
        ...profileFields,
        firstName: s.requiredText('First name', 50),
        lastName: s.requiredText('Last name', 50),
        email: s.email,
        password: s.newPassword,
        phoneNumber: z.preprocess((v) => (v === '' ? null : v), s.phone.nullish()),
    })
    .refine((v) => v.collegeName || v.profession, { message: 'Either College Name or Profession must be provided.', path: ['collegeName'] });

const login = z.object({
    email: z.string({ error: 'Email is required.' }).trim().toLowerCase().min(1, 'Email is required.').max(255),
    password,
});

const changePassword = z.object({ currentPassword: password, newPassword: s.newPassword });
const forgotPassword = z.object({ email: s.email });
const resetParams = z.object({ userId: s.uuid('user ID'), token: z.string().min(1).max(2000) });

/** `password` is accepted as an alias of `newPassword` for older clients. */
const resetPassword = z.preprocess(
    (body) => ({ newPassword: body?.newPassword ?? body?.password }),
    z.object({ newPassword: s.newPassword })
);

const verifyEmail = z.object({ token: z.string({ error: 'Token is required.' }).min(1).max(2000) });

module.exports = { register, login, changePassword, verifyEmail, forgotPassword, resetParams, resetPassword };
