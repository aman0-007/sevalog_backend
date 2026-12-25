CREATE TABLE gallery_posts (
    post_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(150) NOT NULL,
    category VARCHAR(60) NOT NULL,
    description TEXT,
    people_reached INTEGER NOT NULL DEFAULT 0 CHECK (people_reached >= 0),
    image_type VARCHAR(20) NOT NULL CHECK (image_type IN ('image/jpeg', 'image/png', 'image/webp')),
    image_data BYTEA NOT NULL,
    created_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_gallery_posts_created ON gallery_posts (created_at DESC);
