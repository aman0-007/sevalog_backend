-- When the owner of the address opened the link we sent. NULL = not confirmed yet.
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMP WITH TIME ZONE;

-- 'full' admins also see health and personal details and manage accounts.
ALTER TABLE users ADD COLUMN admin_level VARCHAR(20) NOT NULL DEFAULT 'coordinator'
    CONSTRAINT chk_admin_level CHECK (admin_level IN ('full', 'coordinator'));

-- Nobody loses access: existing accounts count as confirmed, existing admins stay full admins.
ALTER TABLE users DISABLE TRIGGER USER;
UPDATE users SET email_verified_at = COALESCE(created_at, CURRENT_TIMESTAMP);
UPDATE users SET admin_level = 'full' WHERE role = 'admin';
ALTER TABLE users ENABLE TRIGGER USER;
