-- Deadlines moved by the up migration keep their new value.
ALTER TABLE events DROP CONSTRAINT chk_registration_deadline;
ALTER TABLE events ADD CONSTRAINT chk_registration_deadline
CHECK (registration_deadline IS NULL OR registration_deadline <= (event_date + end_time));
