const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../helpers/env');
const { assertValidEvent, assertQrWindow, registrationStatus } = require('../../src/modules/events/events.rules');

const now = new Date('2026-05-10T06:00:00Z');
const event = { event_date: '2026-05-12', start_time: '10:00', end_time: '12:00', volunteers_needed: 5, min_volunteers: 1, max_volunteers: 10 };
const check = (changes, options = {}) => () => assertValidEvent({ ...event, ...changes }, { now, ...options });

test('accepts a valid event and reports each broken rule', () => {
    assert.doesNotThrow(check({}));
    assert.throws(check({ event_date: '2026-05-09' }), /past/);
    assert.doesNotThrow(check({ event_date: '2026-05-09' }, { mustBeInFuture: false }));
    assert.throws(check({ end_time: '09:00' }), /End time/);
    assert.throws(check({ registration_deadline: new Date('2026-05-12T04:30:00Z') }), /deadline/);
    assert.throws(check({ min_volunteers: 11 }), /Minimum/);
    assert.throws(check({ volunteers_needed: 11 }), /needed/);
    assert.throws(check({ min_volunteers: 6 }), /needed/);
    assert.doesNotThrow(check({ max_volunteers: null, volunteers_needed: 500 }));
});

test('"today" is the date in India, not in UTC', () => {
    const lateEvening = new Date('2026-05-10T20:00:00Z'); // already 11 May in India
    assert.throws(check({ event_date: '2026-05-10' }, { now: lateEvening }), /past/);
});

test('QR codes only work around the event', () => {
    const published = { status: 'published', starts_at: new Date('2026-05-12T04:30:00Z'), ends_at: new Date('2026-05-12T06:30:00Z') };
    const at = (time, type) => () => assertQrWindow(published, type, new Date(`2026-05-12T${time}Z`));
    assert.throws(at('03:59:00', 'checkin'), /opens 30 minutes before/);
    assert.doesNotThrow(at('04:00:00', 'checkin'));
    assert.throws(at('06:31:00', 'checkin'), /ended/);
    assert.throws(at('04:29:00', 'checkout'), /before the event starts/);
    assert.doesNotThrow(at('08:29:00', 'checkout'));
    assert.throws(at('08:31:00', 'checkout'), /closed/);
    assert.throws(() => assertQrWindow({ ...published, status: 'draft' }, 'checkin'), /published/);
});

test('registration status text', () => {
    const open = { registration_open: true, current_registered: 0, max_volunteers: 2 };
    const closesIn = (hours) => registrationStatus({ ...open, registration_deadline: new Date(now.getTime() + hours * 3_600_000) }, now);
    assert.equal(registrationStatus({ ...open, registration_open: false }, now), 'Closed');
    assert.equal(registrationStatus({ ...open, current_registered: 2 }, now), 'Full');
    assert.equal(registrationStatus(open, now), 'Open');
    assert.equal(closesIn(72), 'Closes in 3 days');
    assert.equal(closesIn(30), 'Closes tomorrow');
    assert.equal(closesIn(1), 'Closes in 1 hour');
    assert.equal(closesIn(0.5), 'Closes soon');
});
