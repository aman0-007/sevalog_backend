const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, pool, useApi, request, createVolunteer, createAdmin } = require('../helpers/api');
const { signResetToken } = require('../../src/modules/auth/tokens');
const authRepository = require('../../src/modules/auth/auth.repository');

useApi();

const login = (email, password = PASSWORD) => request('POST', '/api/auth/login', { body: { email, password } });
const me = (token) => request('GET', '/api/auth/me', { token });

test('health, readiness, docs and unknown endpoints', async () => {
    assert.equal((await request('GET', '/api/health')).status, 200);
    assert.equal((await request('GET', '/api/ready')).body.status, 'READY');
    assert.equal((await request('GET', '/api/openapi.json')).status, 200);
    assert.equal((await request('GET', '/api')).status, 302);
    const missing = await request('GET', '/api/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.success, false);
    assert.equal((await request('POST', '/api/auth/login', { body: '{broken' })).body.code, 'INVALID_JSON');
});

test('register stores the whole profile, and email and phone are unique', async () => {
    const user = await createVolunteer({ email: 'Whole@Example.org', phoneNumber: '9876543210', dateOfBirth: '2001-02-28', skills: ['Art'], bloodGroup: 'O+' });
    assert.equal(user.role, 'volunteer');
    assert.equal(user.email, 'whole@example.org');
    const { data } = (await request('GET', '/api/volunteer/profile', { token: user.token })).body;
    assert.equal(data.date_of_birth, '2001-02-28');
    assert.deepEqual(data.skills, ['Art']);

    const again = (changes) =>
        request('POST', '/api/auth/register', { body: { firstName: 'B', lastName: 'C', email: 'other@example.org', password: PASSWORD, profession: 'X', ...changes } });
    assert.equal((await again({ email: 'WHOLE@example.org' })).status, 409);
    assert.equal((await again({ phoneNumber: '9876543210' })).status, 409);
    assert.equal((await again({ firstName: 'x'.repeat(80) })).status, 400);
    assert.equal((await again({ role: 'admin', email: 'sneaky@example.org' })).body.data.user.role, 'volunteer');
});

test('repeated wrong passwords are blocked, without locking out other accounts', async () => {
    const [victim, other] = [await createVolunteer(), await createVolunteer()];
    for (let i = 0; i < 3; i += 1) assert.equal((await login(victim.email, 'wrong-password')).status, 401);
    assert.equal((await login(victim.email, 'wrong-password')).status, 429);
    assert.equal((await login(other.email)).status, 200);
});

test('changing the password signs out other sessions; a wrong one does not end this session', async () => {
    const user = await createVolunteer();
    const change = (body) => request('PUT', '/api/auth/change-password', { token: user.token, body });
    const wrong = await change({ currentPassword: 'nope-nope', newPassword: 'brand-new-pass' });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.code, 'INVALID_CURRENT_PASSWORD');
    const changed = await change({ currentPassword: PASSWORD, newPassword: 'brand-new-pass' });
    assert.equal(changed.status, 200);
    assert.equal((await me(user.token)).status, 401);
    assert.equal((await me(changed.body.data.token)).status, 200);
});

test('forgot password never reveals the link or whether the account exists', async () => {
    const admin = await createAdmin();
    const ask = (email) => request('POST', '/api/auth/forgot-password', { body: { email } });
    const [known, unknown] = [await ask(admin.email), await ask('nobody@example.org')];
    assert.equal(known.status, 200);
    assert.deepEqual(known.body, unknown.body);
    assert.deepEqual(Object.keys(known.body).sort(), ['message', 'success']);
});

test('a reset link works once and signs out existing sessions', async () => {
    const user = await createVolunteer();
    const token = signResetToken(await authRepository.findCredentials(pool, user.userId));
    const reset = (t, body) => request('POST', `/api/auth/reset-password/${user.userId}/${t}`, { body });
    assert.equal((await reset(token, { newPassword: 'short' })).status, 400);
    assert.equal((await reset(user.token, { newPassword: 'a-new-password' })).status, 400, 'a login token is not a reset token');
    assert.equal((await reset(token, { newPassword: 'a-new-password' })).status, 200);
    assert.equal((await reset(token, { newPassword: 'another-password' })).status, 400);
    assert.equal((await me(user.token)).status, 401);
    assert.equal((await login(user.email, 'a-new-password')).status, 200);
});

test('roles are enforced, and invalid tokens are rejected', async () => {
    const [volunteer, admin] = [await createVolunteer(), await createAdmin()];
    assert.equal((await request('GET', '/api/admin/events', { token: volunteer.token })).status, 403);
    assert.equal((await request('GET', '/api/volunteer/profile', { token: admin.token })).status, 403);
    assert.equal((await request('GET', '/api/admin/events')).status, 401);
    assert.equal((await me('garbage')).body.code, 'TOKEN_INVALID');
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ userId: admin.userId, role: 'admin' })).toString('base64url')}.`;
    assert.equal((await me(unsigned)).status, 401);
});
