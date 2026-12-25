const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../helpers/env');
const { parseIstDateTime, istDate } = require('../../src/common/time');
const { likePattern } = require('../../src/common/sql');
const { escapeHtml } = require('../../src/common/html');
const { fromDatabaseError } = require('../../src/common/errors');
const { register } = require('../../src/modules/auth/auth.schema');
const { loadMigrations } = require('../../src/config/migrations');
const passwordResetEmail = require('../../src/templates/passwordResetEmail');

test('timestamps without an offset are India time', () => {
    assert.equal(parseIstDateTime('2026-05-12T10:00').toISOString(), '2026-05-12T04:30:00.000Z');
    assert.equal(parseIstDateTime('2026-05-12T10:00:00Z').toISOString(), '2026-05-12T10:00:00.000Z');
    assert.equal(parseIstDateTime('2026-05-12').toISOString(), '2026-05-11T18:30:00.000Z');
    assert.equal(parseIstDateTime('nonsense'), null);
    assert.equal(istDate(new Date('2026-05-10T20:00:00Z')), '2026-05-11');
});

test('escaping', () => {
    assert.equal(likePattern('50%_a\\'), '%50\\%\\_a\\\\%');
    assert.equal(escapeHtml(`<b a="1">'&`), '&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
    const mail = passwordResetEmail({ name: '<img src=x>', email: 'a@b.c', resetUrl: 'https://x/y' });
    assert.ok(!mail.html.includes('<img src=x>'));
    assert.ok(mail.html.includes('https://x/y'));
});

test('database errors become safe API errors', () => {
    assert.equal(fromDatabaseError({ code: '23505', constraint: 'users_email_key' }).status, 409);
    assert.equal(fromDatabaseError({ code: '22001' }).status, 400);
    assert.equal(fromDatabaseError({ code: '40P01' }).status, 503);
    assert.equal(fromDatabaseError({ code: 'ECONNREFUSED' }).status, 503);
    assert.equal(fromDatabaseError(new Error('boom')), null);
});

test('registration input is validated and cleaned', () => {
    const valid = { firstName: ' Asha ', lastName: 'Rao', email: ' A@Example.ORG ', password: ' 12345678', profession: 'Teacher', phoneNumber: '', bloodGroup: '' };
    const parsed = register.parse(valid);
    assert.equal(parsed.firstName, 'Asha');
    assert.equal(parsed.email, 'a@example.org');
    assert.equal(parsed.password, ' 12345678', 'passwords are never trimmed');
    assert.equal(parsed.phoneNumber, null);
    const fails = (changes) => assert.equal(register.safeParse({ ...valid, ...changes }).success, false, JSON.stringify(changes));
    fails({ email: 'not-an-email' });
    fails({ password: 'short' });
    fails({ password: 'x'.repeat(73) });
    fails({ phoneNumber: 'abc' });
    fails({ firstName: 'x'.repeat(80) });
    fails({ profession: '' });
    fails({ dateOfBirth: '2999-01-01' });
});

test('migration files are numbered without gaps', () => {
    loadMigrations().forEach((m, i) => assert.equal(m.version, i + 1, m.id));
});
