const express = require('express');
const { validate } = require('../middlewares/validate');
const { authenticate, requireRole, requireFullAdmin } = require('../middlewares/authenticate');
const stats = require('../modules/stats/stats.controller');
const events = require('../modules/events/events.controller');
const eventsSchema = require('../modules/events/events.schema');
const attendance = require('../modules/attendance/attendance.controller');
const attendanceSchema = require('../modules/attendance/attendance.schema');
const volunteers = require('../modules/volunteers/volunteers.controller');
const volunteersSchema = require('../modules/volunteers/volunteers.schema');
const tasks = require('../modules/tasks/tasks.controller');
const tasksSchema = require('../modules/tasks/tasks.schema');
const gallery = require('../modules/gallery/gallery.controller');
const gallerySchema = require('../modules/gallery/gallery.schema');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

router.get('/dashboard-stats', stats.adminDashboard);

// Events
const eventId = validate({ params: eventsSchema.idParams });
router.get('/events', validate({ query: eventsSchema.list }), events.listForAdmin);
router.post('/events', validate({ body: eventsSchema.create }), events.create);
router.get('/events/:id', eventId, events.getForAdmin);
router.put('/events/:id', validate({ params: eventsSchema.idParams, body: eventsSchema.update }), events.update);
router.delete('/events/:id', eventId, events.remove);
router.post('/events/:id/publish', eventId, events.publish);
router.post('/events/:id/complete', eventId, events.complete);
router.post('/events/:id/cancel', eventId, events.cancel);
router.post('/events/:id/archive', eventId, events.archive);

// Attendance
router.get('/events/:id/qr-token', validate({ params: eventsSchema.idParams, query: attendanceSchema.qrQuery }), events.createQrToken);
router.put('/events/:id/attendance', validate({ params: eventsSchema.idParams, body: attendanceSchema.updateByVolunteer }), attendance.updateByVolunteer);
router.patch(
    '/events/:id/attendance/:registrationId',
    validate({ params: attendanceSchema.registrationParams, body: attendanceSchema.updateByRegistration }),
    attendance.updateByRegistration
);

// Volunteers
const volunteerId = validate({ params: volunteersSchema.idParams });
router.get('/volunteers', validate({ query: volunteersSchema.list }), volunteers.list);
router.get('/volunteers/:id', volunteerId, volunteers.getDetails);
router.patch('/volunteers/:id', requireFullAdmin, validate({ params: volunteersSchema.idParams, body: volunteersSchema.adminUpdate }), volunteers.adminUpdate);
router.delete('/volunteers/:id', requireFullAdmin, volunteerId, volunteers.deactivate);
router.post('/volunteers/:id/reactivate', requireFullAdmin, volunteerId, volunteers.reactivate);

// Tasks
const taskId = validate({ params: tasksSchema.idParams });
router.get('/admins', tasks.listAssignableAdmins);
router.get('/tasks', validate({ query: tasksSchema.list }), tasks.list);
router.post('/tasks', validate({ body: tasksSchema.create }), tasks.create);
router.get('/tasks/:id', taskId, tasks.getForAdmin);
router.put('/tasks/:id', validate({ params: tasksSchema.idParams, body: tasksSchema.update }), tasks.update);
router.delete('/tasks/:id', taskId, tasks.remove);
router.patch('/tasks/:id/status', validate({ params: tasksSchema.idParams, body: tasksSchema.changeStatus }), tasks.changeStatus);
router.patch('/tasks/:id/progress', validate({ params: tasksSchema.idParams, body: tasksSchema.progress }), tasks.updateProgress);

// Gallery (images arrive as base64, so this route accepts larger bodies)
router.post('/gallery', express.json({ limit: '3mb' }), validate({ body: gallerySchema.create }), gallery.create);
router.delete('/gallery/:id', validate({ params: gallerySchema.idParams }), gallery.remove);

module.exports = router;
