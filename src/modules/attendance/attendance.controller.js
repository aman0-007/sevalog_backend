const { sendOk } = require('../../common/http');
const service = require('./attendance.service');

module.exports = {
    register: async (req, res) => {
        const attendance = await service.register(req.valid.params.id, req.user.userId);
        const message =
            attendance.status === 'waitlisted'
                ? 'This event is full. You have been added to the waitlist.'
                : 'Successfully registered for the event.';
        sendOk(res, { message, data: attendance });
    },
    withdraw: async (req, res) => {
        await service.withdraw(req.valid.params.id, req.user.userId);
        sendOk(res, { message: 'Successfully withdrawn from event.' });
    },
    checkIn: async (req, res) =>
        sendOk(res, { message: 'Check-in successful.', data: await service.checkIn(req.valid.body.token, req.user.userId) }),
    checkOut: async (req, res) =>
        sendOk(res, { message: 'Checkout completed successfully.', data: await service.checkOut(req.valid.body.token, req.user.userId) }),

    updateByVolunteer: async (req, res) =>
        sendOk(res, {
            message: 'Attendance record updated successfully.',
            data: await service.updateByVolunteer(req.valid.params.id, req.valid.body, req.user.userId),
        }),
    updateByRegistration: async (req, res) =>
        sendOk(res, {
            message: 'Attendance record updated successfully.',
            data: await service.updateByRegistration(req.valid.params.id, req.valid.params.registrationId, req.valid.body, req.user.userId),
        }),
};
