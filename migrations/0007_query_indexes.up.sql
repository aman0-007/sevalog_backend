CREATE INDEX idx_attendance_event_waitlist ON attendance (event_id, created_at) WHERE status = 'waitlisted';
CREATE INDEX idx_event_timeline_event ON event_timeline (event_id, timestamp DESC);
CREATE INDEX idx_event_timeline_recent ON event_timeline (timestamp DESC);
CREATE INDEX idx_task_timeline_task ON task_timeline (task_id, timestamp DESC);
