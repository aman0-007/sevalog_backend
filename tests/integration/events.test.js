const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pool, useApi, request, createVolunteer, createAdmin, createEvent, eventInput, moveEvent, signUp, inDays } = require('../helpers/api');

useApi();

const adminGet = async (admin, id) => (await request('GET', `/api/admin/events/${id}`, { token: admin.token })).body.data;
const statusOf = async (volunteer, id) =>
    (await request('GET', '/api/volunteer/events', { token: volunteer.token })).body.data.find((e) => e.event_id === id);
const withdraw = (volunteer, id) => request('POST', `/api/volunteer/events/${id}/withdraw`, { token: volunteer.token });

test('create, edit and publish an event', async () => {
    const admin = await createAdmin();
    const post = (body) => request('POST', '/api/admin/events', { token: admin.token, body });
    assert.equal((await post(eventInput({ event_date: inDays(-1) }))).status, 400);
    assert.equal((await post(eventInput({ google_maps_link: 'javascript:alert(1)' }))).status, 400);
    assert.equal((await post(eventInput({ title: '' }))).body.message, 'Title is required.');

    const id = await createEvent(admin, { description: 'Bring gloves', registration_deadline: `${inDays(3)}T09:00` }, { publish: false });
    const put = (body) => request('PUT', `/api/admin/events/${id}`, { token: admin.token, body });
    const edited = await put({ title: 'New title' });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.description, 'Bring gloves', 'fields that are not sent stay unchanged');
    assert.equal(edited.body.data.event_date, inDays(3));
    assert.equal(edited.body.data.registration_deadline, new Date(`${inDays(3)}T09:00:00+05:30`).toISOString());
    assert.equal((await put({ end_time: '09:00' })).status, 400);
    assert.equal((await request('POST', `/api/admin/events/${id}/complete`, { token: admin.token })).status, 400);
    assert.equal((await request('POST', `/api/admin/events/${id}/publish`, { token: admin.token })).status, 200);
});

test('admin list: filters, search and pagination', async () => {
    const admin = await createAdmin();
    const ongoing = await createEvent(admin, { title: 'Ongoing 100% fun' });
    await moveEvent(ongoing, { date: inDays(-1) });
    const list = async (query) => (await request('GET', `/api/admin/events?${query}`, { token: admin.token })).body;
    assert.ok((await list('status=ongoing')).data.some((e) => e.event_id === ongoing && e.has_ended));
    assert.ok((await list('status=upcoming')).data.every((e) => e.dynamic_status === 'upcoming'));
    assert.equal((await list('search=100%25')).data.length, 1);
    const page = await list('limit=1&offset=1');
    assert.equal(page.data.length, 1);
    assert.equal(page.pagination.currentPage, 2);
    assert.equal((await list('limit=-5&offset=abc')).success, true);
    assert.equal((await list('status=bogus')).success, false);
});

test('waitlist: joining, promotion on withdrawal, and signing up again', async () => {
    const [admin, a, b, c] = [await createAdmin(), await createVolunteer(), await createVolunteer(), await createVolunteer()];
    const id = await createEvent(admin, { max_volunteers: 1 });
    assert.equal((await signUp(a, id)).body.data.status, 'registered');
    const second = await signUp(b, id);
    assert.equal(second.body.data.status, 'waitlisted');
    assert.match(second.body.message, /waitlist/);
    await signUp(c, id);
    assert.equal((await signUp(a, id)).status, 400);
    assert.equal((await statusOf(c, id)).is_full, true);

    assert.equal((await withdraw(a, id)).status, 200);
    assert.equal((await statusOf(b, id)).user_registration_status, 'registered', 'first in line gets the place');
    assert.equal((await statusOf(c, id)).user_registration_status, 'waitlisted');

    assert.equal((await signUp(a, id)).body.data.status, 'waitlisted', 'rejoining goes to the back of the line');
    await withdraw(b, id);
    assert.equal((await statusOf(c, id)).user_registration_status, 'registered');
    assert.equal((await statusOf(a, id)).user_registration_status, 'waitlisted');
});

test('raising the limit or deactivating a volunteer also frees places', async () => {
    const [admin, a, b, c] = [await createAdmin(), await createVolunteer(), await createVolunteer(), await createVolunteer()];
    const id = await createEvent(admin, { max_volunteers: 1 });
    for (const v of [a, b, c]) await signUp(v, id);
    const put = (body) => request('PUT', `/api/admin/events/${id}`, { token: admin.token, body });
    await put({ max_volunteers: 2 });
    assert.equal((await statusOf(b, id)).user_registration_status, 'registered');
    assert.match((await put({ max_volunteers: 1 })).body.message, /already registered/);
    await request('DELETE', `/api/admin/volunteers/${a.userId}`, { token: admin.token });
    assert.equal((await statusOf(c, id)).user_registration_status, 'registered');
});

test('simultaneous sign-ups never exceed the limit', async () => {
    const admin = await createAdmin();
    const volunteers = await Promise.all(Array.from({ length: 6 }, () => createVolunteer()));
    const id = await createEvent(admin, { max_volunteers: 2, volunteers_needed: 2 });
    const results = await Promise.all(volunteers.map((v) => signUp(v, id)));
    assert.equal(results.filter((r) => r.body.data.status === 'registered').length, 2);
    assert.equal(results.filter((r) => r.body.data.status === 'waitlisted').length, 4);
});

test('no registration after the deadline or the start; withdrawal closes 30 minutes before', async () => {
    const [admin, a, b] = [await createAdmin(), await createVolunteer(), await createVolunteer()];
    const id = await createEvent(admin);
    await signUp(a, id);
    await pool.query(`UPDATE events SET registration_deadline = CURRENT_TIMESTAMP - INTERVAL '1 minute' WHERE event_id = $1`, [id]);
    assert.match((await signUp(b, id)).body.message, /deadline/);
    await moveEvent(id, { date: inDays(0), start: '00:00', end: '23:59' });
    assert.match((await signUp(b, id)).body.message, /started/);
    assert.equal((await statusOf(a, id)).can_withdraw, false);
    assert.match((await withdraw(a, id)).body.message, /30 minutes/);
});

test('check-in and check-out with QR codes', async () => {
    const [admin, a, stranger] = [await createAdmin(), await createVolunteer(), await createVolunteer()];
    const id = await createEvent(admin);
    await signUp(a, id);
    const qr = (type) => request('GET', `/api/admin/events/${id}/qr-token?type=${type}`, { token: admin.token });
    assert.match((await qr('checkin')).body.message, /opens 30 minutes before/);

    await moveEvent(id, { date: inDays(0), start: '00:00', end: '23:59' });
    const checkin = (await qr('checkin')).body.data.token;
    await qr('checkin');
    const scan = (volunteer, action, token) => request('POST', `/api/volunteer/events/check-${action}`, { token: volunteer.token, body: { token } });
    const bad = await scan(a, 'in', 'garbage');
    assert.equal(bad.status, 400, 'a bad QR code must not look like an expired session');
    assert.equal((await scan(a, 'out', checkin)).body.code, 'QR_WRONG_TYPE');
    assert.equal((await scan(a, 'in', a.token)).status, 400, 'a login token is not a QR code');
    assert.equal((await request('GET', '/api/auth/me', { token: checkin })).status, 401, 'a QR code is not a login token');
    assert.equal((await scan(stranger, 'in', checkin)).status, 400);
    assert.equal((await scan(a, 'in', checkin)).body.data.status, 'present');
    assert.equal((await scan(a, 'in', checkin)).status, 400);
    const checkout = (await qr('checkout')).body.data.token;
    assert.equal((await scan(a, 'out', checkout)).status, 200);
    assert.equal((await scan(a, 'out', checkout)).status, 400);

    const log = (await adminGet(admin, id)).timeline.filter((t) => t.action === 'Check-in QR Generated');
    assert.equal(log.length, 1, 'refreshing the kiosk does not flood the log');
});

test('completing an event closes attendance and issues certificates that follow corrections', async () => {
    const [admin, a, b, w] = [await createAdmin(), await createVolunteer(), await createVolunteer(), await createVolunteer()];
    const id = await createEvent(admin, { title: 'Clean <b>up</b>', max_volunteers: 2 });
    for (const v of [a, b, w]) await signUp(v, id);
    await moveEvent(id, { date: inDays(-1) });
    const attendance = (volunteer, body) =>
        request('PUT', `/api/admin/events/${id}/attendance`, { token: admin.token, body: { volunteer_id: volunteer.userId, ...body } });

    const present = await attendance(a, { status: 'present' });
    assert.equal(present.body.data.hours_logged, '3.00', 'after the event, "present" means the full schedule');
    assert.equal((await request('POST', `/api/admin/events/${id}/complete`, { token: admin.token })).status, 200);
    const roster = Object.fromEntries((await adminGet(admin, id)).roster.map((r) => [r.user_id, r.attendance_status]));
    assert.deepEqual([roster[a.userId], roster[b.userId], roster[w.userId]], ['present', 'absent', 'withdrawn']);

    const certificates = async (v) => (await request('GET', '/api/volunteer/certificates', { token: v.token })).body.data;
    const [certificate] = await certificates(a);
    assert.equal(certificate.hours_credited, '3.00');
    assert.ok(certificate.description.includes('Clean &lt;b&gt;up&lt;/b&gt;'));
    assert.equal((await certificates(b)).length, 0);
    const verify = () => request('GET', `/api/public/verify-certificate/${certificate.certificate_id}`);
    assert.equal((await verify()).body.data.event, 'Clean <b>up</b>');

    assert.equal((await attendance(a, { hours_logged: 1.5 })).body.data.hours_logged, '1.50');
    assert.equal((await verify()).body.data.hours, '1.50');
    await attendance(a, { status: 'absent' });
    assert.equal((await verify()).status, 410);
    assert.equal((await certificates(a)).length, 0);
    await attendance(a, { status: 'present' });
    assert.equal((await verify()).status, 200);
    await attendance(b, { status: 'present', hours_logged: 2 });
    assert.equal((await certificates(b))[0].hours_credited, '2.00');

    const past = async () => (await request('GET', '/api/public/events?period=past&limit=100')).body.data.some((e) => e.event_id === id);
    const completed = async () => (await request('GET', '/api/admin/dashboard-stats', { token: admin.token })).body.data.overview.total_completed_events;
    const before = await completed();
    assert.ok(await past());
    await request('POST', `/api/admin/events/${id}/archive`, { token: admin.token });
    assert.equal(await completed(), before, 'archiving keeps the event in the statistics');
    assert.ok(await past());
});

test('manual attendance: partial updates, clearing and invalid times', async () => {
    const [admin, a] = [await createAdmin(), await createVolunteer()];
    const id = await createEvent(admin);
    const attendanceId = (await signUp(a, id)).body.data.attendance_id;
    const patch = (body) => request('PATCH', `/api/admin/events/${id}/attendance/${attendanceId}`, { token: admin.token, body });
    const day = inDays(3);
    const times = { check_in_time: `${day}T10:00`, check_out_time: `${day}T12:00` };
    assert.equal((await patch({ status: 'present', ...times })).body.data.hours_logged, '2.00');
    const both = await patch({ ...times, hours_logged: 5, admin_remarks: 'Stayed for cleanup' });
    assert.equal(both.body.data.hours_logged, '5.00', 'hours typed by the admin win over the calculation');
    const statusOnly = await patch({ status: 'present' });
    assert.equal(statusOnly.body.data.check_in_time, both.body.data.check_in_time);
    assert.equal(statusOnly.body.data.admin_remarks, 'Stayed for cleanup');
    const cleared = await patch({ check_out_time: null });
    assert.equal(cleared.body.data.check_out_time, null);
    assert.equal(cleared.body.data.hours_logged, '0.00');
    assert.equal((await patch({ check_out_time: `${day}T09:00` })).status, 400);
    assert.equal((await patch({ hours_logged: 1000 })).status, 400);
    assert.equal((await patch({})).status, 400);
});

test('cancelling and deleting withdraw everybody', async () => {
    const [admin, a, b] = [await createAdmin(), await createVolunteer(), await createVolunteer()];
    for (const [method, suffix] of [['POST', '/cancel'], ['DELETE', '']]) {
        const id = await createEvent(admin, { max_volunteers: 1 });
        await signUp(a, id);
        await signUp(b, id);
        assert.equal((await request(method, `/api/admin/events/${id}${suffix}`, { token: admin.token })).status, 200);
        const { rows } = await pool.query('SELECT DISTINCT status FROM attendance WHERE event_id = $1', [id]);
        assert.deepEqual(rows, [{ status: 'withdrawn' }]);
        assert.equal((await request('GET', `/api/public/events/${id}`)).status, 404);
    }
});

test('public event data has no phone number', async () => {
    const admin = await createAdmin();
    const id = await createEvent(admin, { contact_person_name: 'Meera', contact_person_phone: '9999999999' });
    const { data } = (await request('GET', `/api/public/events/${id}`)).body;
    assert.equal(data.contact_person_name, 'Meera');
    assert.ok(!('contact_person_phone' in data));
    assert.equal((await request('GET', '/api/public/events/not-a-uuid')).status, 400);
    assert.equal((await request('GET', '/api/public/latest-event')).status, 200);
});
