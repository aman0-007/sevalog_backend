const { Router } = require('express');
const { validate } = require('../middlewares/validate');
const { authenticate, requireRole, requireVerifiedEmail } = require('../middlewares/authenticate');
const { idParams } = require('../common/schemas');
const volunteers = require('../modules/volunteers/volunteers.controller');
const volunteersSchema = require('../modules/volunteers/volunteers.schema');
const community = require('../modules/community/community.controller');
const communitySchema = require('../modules/community/community.schema');
const events = require('../modules/events/events.controller');
const eventsSchema = require('../modules/events/events.schema');
const attendance = require('../modules/attendance/attendance.controller');
const attendanceSchema = require('../modules/attendance/attendance.schema');
const certificates = require('../modules/certificates/certificates.controller');
const tasks = require('../modules/tasks/tasks.controller');
const tasksSchema = require('../modules/tasks/tasks.schema');

const router = Router();
router.use(authenticate, requireRole('volunteer'));

router.get('/profile', volunteers.getMyProfile);
router.put('/profile', validate({ body: volunteersSchema.updateProfile }), volunteers.updateMyProfile);
router.get('/dashboard', volunteers.getMyDashboard);

router.get('/feed', validate({ query: communitySchema.feed }), community.feed);
router.get('/leaderboard', validate({ query: communitySchema.leaderboard }), community.leaderboard);

router.get('/events', events.listForVolunteer);
router.post('/events/check-in', validate({ body: attendanceSchema.scan }), attendance.checkIn);
router.post('/events/check-out', validate({ body: attendanceSchema.scan }), attendance.checkOut);
router.post('/events/:id/register', requireVerifiedEmail, validate({ params: eventsSchema.idParams }), attendance.register);
router.post('/events/:id/withdraw', validate({ params: eventsSchema.idParams }), attendance.withdraw);

router.get('/certificates', certificates.listMine);
router.get('/certificates/:id/download', validate({ params: idParams('certificate ID') }), certificates.getMine);

router.get('/tasks', validate({ query: tasksSchema.myList }), tasks.listForVolunteer);
router.get('/tasks/:id', validate({ params: tasksSchema.idParams }), tasks.getForVolunteer);
router.patch('/tasks/:id/progress', validate({ params: tasksSchema.idParams, body: tasksSchema.progress }), tasks.updateProgress);

module.exports = router;
