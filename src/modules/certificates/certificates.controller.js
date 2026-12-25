const { sendOk } = require('../../common/http');
const service = require('./certificates.service');

module.exports = {
    listMine: async (req, res) => sendOk(res, { data: await service.listMine(req.user.userId) }),
    getMine: async (req, res) => sendOk(res, { data: await service.getMine(req.valid.params.id, req.user.userId) }),

    verify: async (req, res) => {
        const c = await service.getVerified(req.valid.params.id);
        sendOk(res, {
            status: 'Valid',
            data: {
                certificate_id: c.certificate_id, volunteer_name: c.volunteer_name, event: c.title, certificate_type: c.type,
                hours: c.hours_credited, description: c.description, issued_at: c.issued_at,
            },
        });
    },
    download: async (req, res) => {
        const c = await service.getVerified(req.valid.params.id);
        sendOk(res, {
            status: 'Valid',
            data: {
                certificate_id: c.certificate_id, type: c.type, hours_credited: c.hours_credited, issued_at: c.issued_at,
                description: c.description, event_title: c.title, event_date: c.event_date,
                first_name: c.first_name, last_name: c.last_name, volunteer_name: c.volunteer_name,
            },
        });
    },
};
