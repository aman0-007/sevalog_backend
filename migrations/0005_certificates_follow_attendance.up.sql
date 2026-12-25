-- Certificates now follow later corrections of attendance and tasks: hours are
-- updated, and a certificate whose reason disappears is revoked (never deleted, so
-- the public verification page can say so).
ALTER TABLE certificates ADD COLUMN revoked_at TIMESTAMP WITH TIME ZONE;
-- NUMERIC(5,2) overflows at 1000 hours, which would block check-outs.
ALTER TABLE certificates ALTER COLUMN hours_credited TYPE NUMERIC(7,2);

DROP TRIGGER trigger_auto_event_certificates ON events;
DROP TRIGGER trigger_auto_task_certificates ON tasks;
DROP FUNCTION generate_activity_certificates();
DROP TRIGGER trig_master_cert_att ON attendance;
DROP TRIGGER trig_master_cert_task ON tasks;
DROP FUNCTION update_master_certificate();
DROP TRIGGER trigger_evaluate_badges ON attendance;
DROP TRIGGER trigger_evaluate_task_badges ON tasks;

-- =====================================================
-- Certificate text. Titles are typed by people and the text is shown as HTML.
-- =====================================================
CREATE FUNCTION html_escape(p_text TEXT) RETURNS TEXT AS $$
    SELECT REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p_text, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$ LANGUAGE sql IMMUTABLE;

CREATE FUNCTION certificate_text(p_type certificate_type, p_category event_category, p_title TEXT, p_hours NUMERIC) RETURNS TEXT AS $$
    SELECT REPLACE(REPLACE(template_text, '{{title}}', html_escape(COALESCE(p_title, ''))), '{{hours}}', COALESCE(p_hours, 0)::TEXT)
    FROM certificate_templates
    WHERE cert_type = p_type
      AND (p_type <> 'event' OR event_category = p_category OR event_category = 'Other')
    ORDER BY (event_category IS NOT DISTINCT FROM p_category) DESC
    LIMIT 1;
$$ LANGUAGE sql STABLE;

UPDATE certificates c SET description = REPLACE(c.description, e.title, html_escape(e.title))
FROM events e WHERE e.event_id = c.event_id AND e.title <> html_escape(e.title);
UPDATE certificates c SET description = REPLACE(c.description, t.title, html_escape(t.title))
FROM tasks t WHERE t.task_id = c.task_id AND t.title <> html_escape(t.title);

-- =====================================================
-- Event certificates: one per present volunteer with hours, once the event is completed.
-- p_user_id = NULL handles every volunteer of the event.
-- =====================================================
CREATE FUNCTION sync_event_certificates(p_event_id UUID, p_user_id UUID) RETURNS VOID AS $$
BEGIN
    INSERT INTO certificates (user_id, type, event_id, hours_credited, description)
    SELECT a.volunteer_id, 'event', e.event_id, a.hours_logged, certificate_text('event', e.category, e.title, a.hours_logged)
    FROM attendance a JOIN events e ON e.event_id = a.event_id
    WHERE a.event_id = p_event_id AND e.completed_at IS NOT NULL
      AND a.status = 'present' AND a.hours_logged > 0
      AND (p_user_id IS NULL OR a.volunteer_id = p_user_id)
    ON CONFLICT (user_id, event_id) DO UPDATE
    SET hours_credited = EXCLUDED.hours_credited, description = EXCLUDED.description, revoked_at = NULL;

    UPDATE certificates c SET revoked_at = CURRENT_TIMESTAMP
    WHERE c.event_id = p_event_id AND c.revoked_at IS NULL
      AND (p_user_id IS NULL OR c.user_id = p_user_id)
      AND NOT EXISTS (
          SELECT 1 FROM attendance a
          WHERE a.event_id = c.event_id AND a.volunteer_id = c.user_id AND a.status = 'present' AND a.hours_logged > 0
      );
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION event_completed_certificates() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
        PERFORM sync_event_certificates(NEW.event_id, NULL);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION attendance_changed_certificates() RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM events WHERE event_id = NEW.event_id AND completed_at IS NOT NULL) THEN
        PERFORM sync_event_certificates(NEW.event_id, NEW.volunteer_id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Task certificates
-- =====================================================
CREATE FUNCTION task_changed_certificates() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.is_deleted = FALSE AND NEW.hours_awarded > 0 THEN
        INSERT INTO certificates (user_id, type, task_id, hours_credited, description)
        VALUES (NEW.assigned_to, 'task', NEW.task_id, NEW.hours_awarded, certificate_text('task', NULL, NEW.title, NEW.hours_awarded))
        ON CONFLICT (user_id, task_id) DO UPDATE
        SET hours_credited = EXCLUDED.hours_credited, description = EXCLUDED.description, revoked_at = NULL;
    ELSE
        UPDATE certificates SET revoked_at = CURRENT_TIMESTAMP WHERE task_id = NEW.task_id AND revoked_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Master certificate: from 60 hours, revoked again below that.
-- =====================================================
CREATE FUNCTION sync_master_certificate(p_user_id UUID) RETURNS VOID AS $$
DECLARE
    total_hrs NUMERIC(9,2);
BEGIN
    -- One at a time per volunteer, otherwise two check-outs could both insert one.
    PERFORM pg_advisory_xact_lock(hashtextextended('master_certificate:' || p_user_id::TEXT, 0));

    SELECT
        COALESCE((SELECT SUM(hours_logged) FROM attendance WHERE volunteer_id = p_user_id AND status = 'present'), 0) +
        COALESCE((SELECT SUM(hours_awarded) FROM tasks WHERE assigned_to = p_user_id AND status = 'completed' AND is_deleted = FALSE), 0)
    INTO total_hrs;

    IF total_hrs < 60 THEN
        UPDATE certificates SET revoked_at = CURRENT_TIMESTAMP
        WHERE user_id = p_user_id AND type = 'master' AND revoked_at IS NULL;
        RETURN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM certificates WHERE user_id = p_user_id AND type = 'master') THEN
        INSERT INTO certificates (user_id, type, hours_credited, description)
        VALUES (p_user_id, 'master', total_hrs, certificate_text('master', NULL, NULL, total_hrs));
    ELSE
        UPDATE certificates
        SET hours_credited = total_hrs, description = certificate_text('master', NULL, NULL, total_hrs),
            issued_at = CURRENT_TIMESTAMP, revoked_at = NULL
        WHERE user_id = p_user_id AND type = 'master' AND (hours_credited <> total_hrs OR revoked_at IS NOT NULL);
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION attendance_changed_master() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'present' OR (TG_OP = 'UPDATE' AND OLD.status = 'present') THEN
        PERFORM sync_master_certificate(NEW.volunteer_id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION task_changed_master() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' OR (TG_OP = 'UPDATE' AND OLD.status = 'completed') THEN
        PERFORM sync_master_certificate(NEW.assigned_to);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Badges: deleted tasks no longer count, and earning one twice at the same moment is harmless.
-- =====================================================
CREATE OR REPLACE FUNCTION trigger_evaluate_badges_func() RETURNS TRIGGER AS $$
DECLARE
    v_user_id UUID;
    v_event_id UUID := NULL;
    badge_rec RECORD;
    current_stat NUMERIC;
BEGIN
    IF TG_TABLE_NAME = 'attendance' THEN
        IF NEW.status != 'present' THEN RETURN NEW; END IF;
        v_user_id := NEW.volunteer_id;
        v_event_id := NEW.event_id;
    ELSIF TG_TABLE_NAME = 'tasks' THEN
        IF NEW.status != 'completed' THEN RETURN NEW; END IF;
        v_user_id := NEW.assigned_to;
        v_event_id := NEW.event_id;
    END IF;

    FOR badge_rec IN (
        SELECT b.* FROM badges b WHERE b.is_active = TRUE AND b.badge_id NOT IN (SELECT badge_id FROM user_badges WHERE user_id = v_user_id)
    ) LOOP
        IF badge_rec.criteria_metric = 'events_count' THEN
            SELECT 
                (SELECT COUNT(*) FROM attendance a LEFT JOIN events e ON a.event_id = e.event_id WHERE a.volunteer_id = v_user_id AND a.status = 'present' AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
                +
                (SELECT COUNT(*) FROM tasks t LEFT JOIN events e ON t.event_id = e.event_id WHERE t.assigned_to = v_user_id AND t.status = 'completed' AND t.is_deleted = FALSE AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
            INTO current_stat;
        ELSIF badge_rec.criteria_metric = 'hours' THEN
            SELECT 
                (SELECT COALESCE(SUM(hours_logged), 0) FROM attendance a LEFT JOIN events e ON a.event_id = e.event_id WHERE a.volunteer_id = v_user_id AND a.status = 'present' AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
                +
                (SELECT COALESCE(SUM(hours_awarded), 0) FROM tasks t LEFT JOIN events e ON t.event_id = e.event_id WHERE t.assigned_to = v_user_id AND t.status = 'completed' AND t.is_deleted = FALSE AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
            INTO current_stat;
        END IF;

        IF current_stat >= badge_rec.criteria_value THEN
            INSERT INTO user_badges (user_id, badge_id) VALUES (v_user_id, badge_rec.badge_id) ON CONFLICT DO NOTHING;
            IF FOUND THEN
                INSERT INTO event_timeline (event_id, user_id, action) VALUES (v_event_id, v_user_id, 'Earned the "' || badge_rec.name || '" badge! 🎉');
            END IF;
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Statistics: deleted tasks no longer count.
-- =====================================================
CREATE OR REPLACE VIEW volunteer_dashboard_stats AS
WITH att_stats AS (
    SELECT volunteer_id AS user_id, COUNT(attendance_id) AS events_attended, COALESCE(SUM(hours_logged), 0) AS event_hours
    FROM attendance WHERE status = 'present' GROUP BY volunteer_id
),
task_stats AS (
    SELECT assigned_to AS user_id, COUNT(task_id) AS tasks_completed, COALESCE(SUM(hours_awarded), 0) AS task_hours
    FROM tasks WHERE status = 'completed' AND is_deleted = FALSE GROUP BY assigned_to
),
user_combined_stats AS (
    SELECT
        u.user_id, u.first_name, u.last_name,
        COALESCE(a.events_attended, 0) + COALESCE(t.tasks_completed, 0) AS total_activities_attended,
        COALESCE(a.event_hours, 0) + COALESCE(t.task_hours, 0) AS total_hours_logged
    FROM users u
    LEFT JOIN att_stats a ON u.user_id = a.user_id
    LEFT JOIN task_stats t ON u.user_id = t.user_id
    WHERE u.role = 'volunteer'
),
user_earned_badges AS (
    SELECT ub.user_id, COALESCE(json_agg(json_build_object('badge_id', b.badge_id, 'name', b.name, 'icon_name', b.icon_name, 'awarded_at', ub.awarded_at)) FILTER (WHERE b.badge_id IS NOT NULL), '[]'::json) as earned_badges
    FROM user_badges ub JOIN badges b ON ub.badge_id = b.badge_id GROUP BY ub.user_id
)
SELECT
    us.user_id, us.first_name, us.last_name, us.total_activities_attended, us.total_hours_logged,
    (SELECT name FROM ranks r WHERE r.min_hours <= us.total_hours_logged ORDER BY r.min_hours DESC LIMIT 1) AS current_rank,
    (SELECT icon_name FROM ranks r WHERE r.min_hours <= us.total_hours_logged ORDER BY r.min_hours DESC LIMIT 1) AS current_rank_icon,
    (SELECT color_hex FROM ranks r WHERE r.min_hours <= us.total_hours_logged ORDER BY r.min_hours DESC LIMIT 1) AS current_rank_color,
    (SELECT min_hours FROM ranks r WHERE r.min_hours > us.total_hours_logged ORDER BY r.min_hours ASC LIMIT 1) AS next_rank_hours,
    COALESCE(ub.earned_badges, '[]'::json) AS earned_badges
FROM user_combined_stats us
LEFT JOIN user_earned_badges ub ON us.user_id = ub.user_id;

-- =====================================================
-- Triggers. hours_logged is calculated by a BEFORE trigger from the two times, and
-- PostgreSQL only matches columns named in the UPDATE, so all four are listed.
-- =====================================================
CREATE TRIGGER trigger_event_certificates AFTER UPDATE OF status ON events
FOR EACH ROW EXECUTE FUNCTION event_completed_certificates();
CREATE TRIGGER trigger_attendance_certificates AFTER INSERT OR UPDATE OF status, check_in_time, check_out_time, hours_logged ON attendance
FOR EACH ROW EXECUTE FUNCTION attendance_changed_certificates();
CREATE TRIGGER trigger_task_certificates AFTER INSERT OR UPDATE OF status, hours_awarded, is_deleted ON tasks
FOR EACH ROW EXECUTE FUNCTION task_changed_certificates();
CREATE TRIGGER trigger_attendance_master AFTER INSERT OR UPDATE OF status, check_in_time, check_out_time, hours_logged ON attendance
FOR EACH ROW EXECUTE FUNCTION attendance_changed_master();
CREATE TRIGGER trigger_task_master AFTER INSERT OR UPDATE OF status, hours_awarded, is_deleted ON tasks
FOR EACH ROW EXECUTE FUNCTION task_changed_master();
CREATE TRIGGER trigger_evaluate_badges AFTER INSERT OR UPDATE OF status, check_in_time, check_out_time, hours_logged ON attendance
FOR EACH ROW EXECUTE FUNCTION trigger_evaluate_badges_func();
CREATE TRIGGER trigger_evaluate_task_badges AFTER INSERT OR UPDATE OF status, hours_awarded, is_deleted ON tasks
FOR EACH ROW EXECUTE FUNCTION trigger_evaluate_badges_func();

-- Existing certificates of volunteers who were corrected to "not present", and of
-- tasks that were deleted, are revoked. All others stay valid, including old ones with 0 hours.
UPDATE certificates c SET revoked_at = CURRENT_TIMESTAMP
WHERE c.type = 'event' AND NOT EXISTS (
    SELECT 1 FROM attendance a WHERE a.event_id = c.event_id AND a.volunteer_id = c.user_id AND a.status = 'present'
);
UPDATE certificates c SET revoked_at = CURRENT_TIMESTAMP
FROM tasks t WHERE t.task_id = c.task_id AND (t.is_deleted OR t.status <> 'completed');
