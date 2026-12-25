/** Pure business rules for events. No database access, so they are easy to unit test. */
const { badRequest } = require('../../common/errors');
const { HOUR, DAY, MINUTE, istDate, istInstant } = require('../../common/time');

const CHECKIN_OPENS_BEFORE = 30 * MINUTE;
const CHECKOUT_CLOSES_AFTER = 2 * HOUR;

/** Check a complete event (for updates: current values merged with the changes). */
function assertValidEvent(event, { mustBeInFuture = true, now = new Date() } = {}) {
    if (mustBeInFuture && event.event_date < istDate(now)) throw badRequest('Event date cannot be in the past.');

    const start = istInstant(event.event_date, event.start_time);
    const end = istInstant(event.event_date, event.end_time);
    if (start >= end) throw badRequest('End time must be after start time.');
    if (event.registration_deadline && new Date(event.registration_deadline) >= start) {
        throw badRequest('Registration deadline must be before event start time.');
    }

    const min = event.min_volunteers ?? 1;
    const { volunteers_needed: needed, max_volunteers: max } = event;
    if (max != null && min > max) throw badRequest('Minimum volunteers cannot exceed maximum volunteers.');
    if (max != null && needed > max) throw badRequest('Volunteers needed cannot exceed maximum volunteers.');
    if (min > needed) throw badRequest('Minimum volunteers cannot exceed volunteers needed.');
}

/** Throws unless a QR code of this type may be shown right now. */
function assertQrWindow(event, type, now = new Date()) {
    if (event.status !== 'published') throw badRequest('QR code can only be generated for published events.');
    if (type === 'checkin') {
        const opensAt = event.starts_at.getTime() - CHECKIN_OPENS_BEFORE;
        if (now < opensAt) {
            throw badRequest(`Check-in opens 30 minutes before the event. Please wait ${Math.ceil((opensAt - now) / MINUTE)} minute(s).`);
        }
        if (now > event.ends_at) throw badRequest('Check-in is no longer available because the event has ended.');
        return;
    }
    assertCheckoutWindow(event, now);
}

function assertCheckoutWindow(event, now = new Date()) {
    if (now < event.starts_at) throw badRequest('Checkout is not available before the event starts.');
    if (now > event.ends_at.getTime() + CHECKOUT_CLOSES_AFTER) {
        throw badRequest('Checkout window has closed. It is only available up to 2 hours after the event ends.');
    }
}

/** Short text for the public event cards, e.g. "Closes in 3 days". */
function registrationStatus(event, now = new Date()) {
    if (!event.registration_open) return 'Closed';
    if (event.max_volunteers && event.current_registered >= event.max_volunteers) return 'Full';
    if (!event.registration_deadline) return 'Open';

    const remaining = new Date(event.registration_deadline) - now;
    const days = Math.floor(remaining / DAY);
    const hours = Math.floor(remaining / HOUR);
    if (remaining < 0) return 'Closed';
    if (days > 1) return `Closes in ${days} days`;
    if (days === 1) return 'Closes tomorrow';
    if (hours > 0) return `Closes in ${hours} hour${hours > 1 ? 's' : ''}`;
    return 'Closes soon';
}

module.exports = { assertValidEvent, assertQrWindow, assertCheckoutWindow, registrationStatus };
