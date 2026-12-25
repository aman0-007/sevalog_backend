-- users.token_version: raising it signs the user out everywhere.
ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;

-- Logins compare emails without case.
CREATE INDEX idx_users_email_lower ON users (LOWER(email));

-- events.completed_at: survives archiving, so archived events still count as completed.
ALTER TABLE events ADD COLUMN completed_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE events DISABLE TRIGGER set_timestamp_events;
UPDATE events e
SET completed_at = COALESCE(
    (SELECT MIN(t.timestamp) FROM event_timeline t WHERE t.event_id = e.event_id AND t.action = 'Event Completed'),
    e.updated_at,
    CURRENT_TIMESTAMP
)
WHERE e.status = 'completed'
   OR (e.status = 'archived' AND EXISTS (
        SELECT 1 FROM event_timeline t WHERE t.event_id = e.event_id AND t.action = 'Event Completed'
   ));
ALTER TABLE events ENABLE TRIGGER set_timestamp_events;

CREATE FUNCTION set_event_completed_at() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_event_completed_at BEFORE INSERT OR UPDATE OF status ON events
FOR EACH ROW EXECUTE FUNCTION set_event_completed_at();
