const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, useApi, request, createVolunteer, createAdmin, createEvent, moveEvent, signUp, inDays } = require('../helpers/api');

useApi();

const createTask = async (admin, body) => (await request('POST', '/api/admin/tasks', { token: admin.token, body: { title: 'Poster', ...body } })).body.data;
const setStatus = (admin, id, body) => request('PATCH', `/api/admin/tasks/${id}/status`, { token: admin.token, body });

test('profile: only sent fields change, and empty fields are cleared', async () => {
    const user = await createVolunteer({ city: 'Pune', gender: 'Female' });
    const put = (body) => request('PUT', '/api/volunteer/profile', { token: user.token, body });
    assert.equal((await put({ profession: 'Teacher', gender: '' })).status, 200);
    const { data } = (await request('GET', '/api/volunteer/profile', { token: user.token })).body;
    assert.equal(data.city, 'Pune');
    assert.equal(data.gender, null);
    assert.equal(data.profession, 'Teacher');
    assert.equal((await put({ collegeName: '', profession: '' })).status, 400);
    assert.equal((await put({ firstName: '' })).status, 400);
    assert.equal((await put({})).status, 400);
});

test('admin directory: search, correct, deactivate and restore', async () => {
    const [admin, user, other] = [await createAdmin(), await createVolunteer({ firstName: 'Zubin' }), await createVolunteer()];
    const list = async (query) => (await request('GET', `/api/admin/volunteers?${query}`, { token: admin.token })).body;
    assert.equal((await list('search=zubin%20rao')).pagination.totalRecords, 1);

    const patch = (body) => request('PATCH', `/api/admin/volunteers/${user.userId}`, { token: admin.token, body });
    assert.equal((await patch({ email: other.email })).status, 409);
    assert.equal((await patch({ email: 'zubin@example.org', phoneNumber: '9123456789' })).status, 200);

    const path = `/api/admin/volunteers/${user.userId}`;
    assert.equal((await request('DELETE', path, { token: admin.token })).status, 200);
    assert.equal((await request('GET', '/api/auth/me', { token: user.token })).status, 401, 'signed out at once');
    assert.ok((await list('status=inactive')).data.some((v) => v.user_id === user.userId));
    const register = await request('POST', '/api/auth/register', {
        body: { firstName: 'Z', lastName: 'R', email: 'zubin@example.org', password: PASSWORD, profession: 'X' },
    });
    assert.equal(register.body.code, 'ACCOUNT_DEACTIVATED');
    assert.equal((await request('POST', `${path}/reactivate`, { token: admin.token })).status, 200);
    assert.equal((await request('POST', '/api/auth/login', { body: { email: 'zubin@example.org', password: PASSWORD } })).status, 200);
    assert.equal((await request('GET', path, { token: admin.token })).body.data.email, 'zubin@example.org');
});

test('tasks: progress, completion with default hours, certificate and closing', async () => {
    const [admin, user] = [await createAdmin(), await createVolunteer()];
    const task = await createTask(admin, { assigned_to: user.userId, hours_awarded: 4 });
    const progress = (status) => request('PATCH', `/api/volunteer/tasks/${task.task_id}/progress`, { token: user.token, body: { status, volunteer_remarks: 'done' } });
    assert.equal((await progress('completed')).status, 400);
    assert.equal((await progress('pending_verification')).status, 200);
    await setStatus(admin, task.task_id, { status: 'in_progress', admin_remarks: 'Please change the colour' });
    const done = await setStatus(admin, task.task_id, { status: 'completed' });
    assert.equal(done.body.data.hours_awarded, '4.00', 'the estimate is kept when no hours are given');
    assert.equal((await progress('in_progress')).body.code, 'TASK_CLOSED');
    assert.equal((await setStatus(admin, task.task_id, { status: 'cancelled' })).status, 400);

    const stats = async () => (await request('GET', '/api/volunteer/dashboard', { token: user.token })).body.data.impact;
    const certificates = async () => (await request('GET', '/api/volunteer/certificates', { token: user.token })).body.data.length;
    assert.equal((await stats()).total_hours_logged, '4.00');
    assert.ok((await stats()).earned_badges.some((b) => b.name === 'The First Brick'));
    assert.equal(await certificates(), 1);
    await request('DELETE', `/api/admin/tasks/${task.task_id}`, { token: admin.token });
    assert.equal(Number((await stats()).total_hours_logged), 0);
    assert.equal(await certificates(), 0);
});

test('tasks: permissions, privacy and validation', async () => {
    const [creator, otherAdmin, user, stranger] = [await createAdmin(), await createAdmin(), await createVolunteer(), await createVolunteer()];
    const task = await createTask(creator, { assigned_to: user.userId, is_public: true });
    const hidden = await createTask(creator, { assigned_to: user.userId, is_public: false });
    assert.equal((await setStatus(otherAdmin, task.task_id, { status: 'completed' })).status, 403);
    await setStatus(creator, task.task_id, { status: 'in_progress', admin_remarks: 'private note' });
    const view = (v, id) => request('GET', `/api/volunteer/tasks/${id}`, { token: v.token });
    assert.equal((await view(user, task.task_id)).body.data.admin_remarks, 'private note');
    assert.equal((await view(stranger, task.task_id)).body.data.admin_remarks, null);
    assert.equal((await view(stranger, hidden.task_id)).status, 404);
    const post = (body) => request('POST', '/api/admin/tasks', { token: creator.token, body });
    assert.equal((await post({ title: 'x', assigned_to: '00000000-0000-4000-8000-000000000000' })).status, 400);
    assert.equal((await post({ title: 'x', assigned_to: user.userId, deadline: '2020-01-01T10:00' })).status, 400);
    assert.equal((await request('GET', '/api/admin/admins', { token: creator.token })).body.data.length >= 2, true);
});

test('60 hours give a master certificate, which is revoked when hours drop below', async () => {
    const [admin, user] = [await createAdmin(), await createVolunteer()];
    const big = await createTask(admin, { assigned_to: user.userId, hours_awarded: 59 });
    const small = await createTask(admin, { assigned_to: user.userId, hours_awarded: 1 });
    const master = async () => (await request('GET', '/api/volunteer/certificates', { token: user.token })).body.data.filter((c) => c.type === 'master');
    await setStatus(admin, big.task_id, { status: 'completed' });
    assert.equal((await master()).length, 0);
    await setStatus(admin, small.task_id, { status: 'completed' });
    assert.equal((await master())[0].hours_credited, '60.00');
    await request('DELETE', `/api/admin/tasks/${small.task_id}`, { token: admin.token });
    assert.equal((await master()).length, 0);
});

test('community: leaderboard groups and a feed without internal entries', async () => {
    const [admin, a, b] = [await createAdmin(), await createVolunteer({ city: 'Nashik', collegeName: 'A College' }), await createVolunteer({ city: 'Nagpur', collegeName: 'B College' })];
    const get = async (path) => (await request('GET', `/api/volunteer/${path}`, { token: a.token })).body;
    assert.deepEqual((await get('leaderboard?type=city')).data.map((r) => r.group_tag), ['Nashik']);
    assert.deepEqual((await get('leaderboard?type=college')).data.map((r) => r.group_tag), ['A College']);
    assert.ok((await get('leaderboard')).data.length >= 2);
    assert.equal((await get('leaderboard?type=planet')).success, false);
    const id = await createEvent(admin);
    await signUp(b, id);
    const actions = (await get('feed?limit=100')).data.map((f) => f.action);
    assert.ok(actions.includes('Event Published'));
    assert.ok(!actions.some((x) => /registration|manually|QR/.test(x)));
});

test('public statistics add up', async () => {
    const [admin, user] = [await createAdmin(), await createVolunteer()];
    const overview = async () => (await request('GET', '/api/public/impact-stats')).body.data.overview;
    const before = await overview();
    const id = await createEvent(admin);
    await signUp(user, id);
    await moveEvent(id, { date: inDays(-1) });
    await request('PUT', `/api/admin/events/${id}/attendance`, { token: admin.token, body: { volunteer_id: user.userId, status: 'present' } });
    await request('POST', `/api/admin/events/${id}/complete`, { token: admin.token });
    const now = await overview();
    assert.equal(now.total_seva_hours_logged - before.total_seva_hours_logged, 3);
    assert.equal(now.total_activities_completed - before.total_activities_completed, 1);
});

test('gallery: publish, show and delete', async () => {
    const [admin, user] = [await createAdmin(), await createVolunteer()];
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const post = (token, image, extra) => request('POST', '/api/admin/gallery', { token, body: { title: 'Drive', category: 'Community', image, ...extra } });
    assert.equal((await post(user.token, png)).status, 403);
    assert.equal((await post(admin.token, `data:image/png;base64,${Buffer.from('<script>').toString('base64')}`)).status, 400);
    assert.equal((await post(admin.token, 'data:image/svg+xml;base64,AAAA')).status, 400);
    assert.equal((await post(admin.token, `data:image/png;base64,${'A'.repeat(4_000_000)}`)).status, 413);
    const created = await post(admin.token, png, { description: 'x'.repeat(500) });
    assert.equal(created.status, 201);
    const [listed] = (await request('GET', '/api/public/gallery')).body.data;
    const image = await request('GET', `/api${listed.image_path}`);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.equal((await request('DELETE', `/api/admin/gallery/${listed.post_id}`, { token: admin.token })).status, 200);
    assert.equal((await request('GET', `/api${listed.image_path}`)).status, 404);
});
