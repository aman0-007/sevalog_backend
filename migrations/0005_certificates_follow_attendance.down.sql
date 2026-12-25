-- Note: without the revoked_at column, revoked certificates count as valid again.
DROP TRIGGER IF EXISTS trigger_event_certificates ON events;
DROP TRIGGER IF EXISTS trigger_attendance_certificates ON attendance;
DROP TRIGGER IF EXISTS trigger_task_certificates ON tasks;
DROP TRIGGER IF EXISTS trigger_attendance_master ON attendance;
DROP TRIGGER IF EXISTS trigger_task_master ON tasks;
DROP TRIGGER IF EXISTS trigger_evaluate_badges ON attendance;
DROP TRIGGER IF EXISTS trigger_evaluate_task_badges ON tasks;
DROP FUNCTION IF EXISTS event_completed_certificates();
DROP FUNCTION IF EXISTS attendance_changed_certificates();
DROP FUNCTION IF EXISTS task_changed_certificates();
DROP FUNCTION IF EXISTS attendance_changed_master();
DROP FUNCTION IF EXISTS task_changed_master();
DROP FUNCTION IF EXISTS sync_master_certificate(UUID);
DROP FUNCTION IF EXISTS sync_event_certificates(UUID, UUID);
DROP FUNCTION IF EXISTS certificate_text(certificate_type, event_category, TEXT, NUMERIC);
DROP FUNCTION IF EXISTS html_escape(TEXT);
ALTER TABLE certificates DROP COLUMN IF EXISTS revoked_at;
ALTER TABLE certificates ALTER COLUMN hours_credited TYPE NUMERIC(5,2);

-- The previous versions, exactly as created in 0001.
CREATE OR REPLACE FUNCTION generate_activity_certificates() RETURNS TRIGGER AS $$
DECLARE
    v_template TEXT;
    v_desc TEXT;
BEGIN
    IF TG_TABLE_NAME = 'events' THEN
        -- Handle Event Completion
        IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
            
            -- Fetch matching template (fallback to 'Other' if specific category isn't found)
            SELECT template_text INTO v_template FROM certificate_templates 
            WHERE cert_type = 'event' AND (event_category = NEW.category OR event_category = 'Other')
            ORDER BY CASE WHEN event_category = NEW.category THEN 1 ELSE 2 END LIMIT 1;
            
            -- Inject the Event Title into the template
            v_desc := REPLACE(v_template, '{{title}}', NEW.title);

            INSERT INTO certificates (user_id, type, event_id, hours_credited, description)
            SELECT volunteer_id, 'event', NEW.event_id, hours_logged, v_desc
            FROM attendance WHERE event_id = NEW.event_id AND status = 'present'
            ON CONFLICT (user_id, event_id) DO NOTHING;
        END IF;

    ELSIF TG_TABLE_NAME = 'tasks' THEN
        -- Handle Task Completion
        IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
            IF NEW.hours_awarded > 0 THEN
                
                -- Fetch Task template
                SELECT template_text INTO v_template FROM certificate_templates WHERE cert_type = 'task' LIMIT 1;
                
                -- Inject the Task Title into the template
                v_desc := REPLACE(v_template, '{{title}}', NEW.title);

                INSERT INTO certificates (user_id, type, task_id, hours_credited, description)
                VALUES (NEW.assigned_to, 'task', NEW.task_id, NEW.hours_awarded, v_desc)
                ON CONFLICT (user_id, task_id) DO NOTHING;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trigger_auto_event_certificates AFTER UPDATE OF status ON events FOR EACH ROW EXECUTE FUNCTION generate_activity_certificates();
CREATE TRIGGER trigger_auto_task_certificates AFTER UPDATE OF status ON tasks FOR EACH ROW EXECUTE FUNCTION generate_activity_certificates();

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
                (SELECT COUNT(*) FROM tasks t LEFT JOIN events e ON t.event_id = e.event_id WHERE t.assigned_to = v_user_id AND t.status = 'completed' AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
            INTO current_stat;
        ELSIF badge_rec.criteria_metric = 'hours' THEN
            SELECT 
                (SELECT COALESCE(SUM(hours_logged), 0) FROM attendance a LEFT JOIN events e ON a.event_id = e.event_id WHERE a.volunteer_id = v_user_id AND a.status = 'present' AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
                +
                (SELECT COALESCE(SUM(hours_awarded), 0) FROM tasks t LEFT JOIN events e ON t.event_id = e.event_id WHERE t.assigned_to = v_user_id AND t.status = 'completed' AND (badge_rec.target_category IS NULL OR e.category = badge_rec.target_category))
            INTO current_stat;
        END IF;

        IF current_stat >= badge_rec.criteria_value THEN
            INSERT INTO user_badges (user_id, badge_id) VALUES (v_user_id, badge_rec.badge_id);
            INSERT INTO event_timeline (event_id, user_id, action) VALUES (v_event_id, v_user_id, 'Earned the "' || badge_rec.name || '" badge! 🎉');
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trigger_evaluate_badges AFTER INSERT OR UPDATE OF status, check_out_time ON attendance FOR EACH ROW EXECUTE FUNCTION trigger_evaluate_badges_func();
CREATE TRIGGER trigger_evaluate_task_badges AFTER INSERT OR UPDATE OF status, hours_awarded ON tasks FOR EACH ROW EXECUTE FUNCTION trigger_evaluate_badges_func();

CREATE OR REPLACE FUNCTION update_master_certificate() RETURNS TRIGGER AS $$
DECLARE
    v_user_id UUID;
    total_hrs NUMERIC(7,2);
    cert_exists BOOLEAN;
    v_template TEXT;
    v_desc TEXT;
BEGIN
    IF TG_TABLE_NAME = 'attendance' THEN
        v_user_id := NEW.volunteer_id;
    ELSIF TG_TABLE_NAME = 'tasks' THEN
        v_user_id := NEW.assigned_to;
    END IF;

    SELECT 
        COALESCE((SELECT SUM(hours_logged) FROM attendance WHERE volunteer_id = v_user_id AND status = 'present'), 0) +
        COALESCE((SELECT SUM(hours_awarded) FROM tasks WHERE assigned_to = v_user_id AND status = 'completed'), 0)
    INTO total_hrs;

    IF total_hrs >= 60.00 THEN
        SELECT EXISTS(SELECT 1 FROM certificates WHERE user_id = v_user_id AND type = 'master') INTO cert_exists;
        
        -- Fetch Master template and inject the Total Hours
        SELECT template_text INTO v_template FROM certificate_templates WHERE cert_type = 'master' LIMIT 1;
        v_desc := REPLACE(v_template, '{{hours}}', total_hrs::TEXT);

        IF cert_exists THEN
            UPDATE certificates 
            SET hours_credited = total_hrs, issued_at = CURRENT_TIMESTAMP, description = v_desc 
            WHERE user_id = v_user_id AND type = 'master';
        ELSE
            INSERT INTO certificates (user_id, type, hours_credited, description) 
            VALUES (v_user_id, 'master', total_hrs, v_desc);
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trig_master_cert_att AFTER INSERT OR UPDATE OF status, check_out_time ON attendance FOR EACH ROW EXECUTE FUNCTION update_master_certificate();
CREATE TRIGGER trig_master_cert_task AFTER INSERT OR UPDATE OF status, hours_awarded ON tasks FOR EACH ROW EXECUTE FUNCTION update_master_certificate();

CREATE OR REPLACE VIEW volunteer_dashboard_stats AS
WITH att_stats AS (
    SELECT volunteer_id AS user_id, COUNT(attendance_id) AS events_attended, COALESCE(SUM(hours_logged), 0) AS event_hours
    FROM attendance WHERE status = 'present' GROUP BY volunteer_id
),
task_stats AS (
    SELECT assigned_to AS user_id, COUNT(task_id) AS tasks_completed, COALESCE(SUM(hours_awarded), 0) AS task_hours
    FROM tasks WHERE status = 'completed' GROUP BY assigned_to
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
