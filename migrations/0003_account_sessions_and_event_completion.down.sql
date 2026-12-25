DROP TRIGGER IF EXISTS trigger_event_completed_at ON events;
DROP FUNCTION IF EXISTS set_event_completed_at();
ALTER TABLE events DROP COLUMN IF EXISTS completed_at;
DROP INDEX IF EXISTS idx_users_email_lower;
ALTER TABLE users DROP COLUMN IF EXISTS token_version;
