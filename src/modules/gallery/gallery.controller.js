const { pool } = require('../../config/database');
const { notFound } = require('../../common/errors');
const { sendOk, paginationMeta, splitCount } = require('../../common/http');
const repository = require('./gallery.repository');

// Simple CRUD without business rules, so there is no service layer here.
module.exports = {
    list: async (req, res) => {
        const { rows, total } = splitCount(await repository.list(pool, req.valid.query));
        sendOk(res, { pagination: paginationMeta(total, req.valid.query), data: rows });
    },
    getImage: async (req, res) => {
        const image = await repository.findImage(pool, req.valid.params.id);
        if (!image) throw notFound('Image not found.');
        res.set({
            'Content-Type': image.image_type,
            'Cache-Control': 'public, max-age=86400',
            'Cross-Origin-Resource-Policy': 'cross-origin',
        });
        res.send(image.image_data);
    },
    create: async (req, res) =>
        sendOk(res, { httpStatus: 201, message: 'Activity published.', data: await repository.insert(pool, req.valid.body, req.user.userId) }),
    remove: async (req, res) => {
        if (!(await repository.remove(pool, req.valid.params.id))) throw notFound('Gallery post not found.');
        sendOk(res, { message: 'Activity removed.' });
    },
};
