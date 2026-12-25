-- The old check compared the deadline with the event end in the database session's
-- timezone (usually UTC), so a deadline up to 5.5 hours after the end was accepted.
ALTER TABLE events DROP CONSTRAINT chk_registration_deadline;

-- Existing deadlines after the end of the event are moved to the end.
UPDATE events
SET registration_deadline = (event_date + end_time) AT TIME ZONE 'Asia/Kolkata'
WHERE registration_deadline > (event_date + end_time) AT TIME ZONE 'Asia/Kolkata';

ALTER TABLE events ADD CONSTRAINT chk_registration_deadline
CHECK (registration_deadline IS NULL OR registration_deadline <= (event_date + end_time) AT TIME ZONE 'Asia/Kolkata');
