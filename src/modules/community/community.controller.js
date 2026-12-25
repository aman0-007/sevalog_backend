const { pool } = require('../../config/database');
const { sendOk } = require('../../common/http');
const repository = require('./community.repository');

// Plain reads without business rules, so there is no service layer here.
module.exports = {
    feed: async (req, res) => sendOk(res, { data: await repository.feed(pool, req.valid.query.limit) }),
    leaderboard: async (req, res) => {
        const { type, limit } = req.valid.query;
        sendOk(res, { data: await repository.leaderboard(pool, type, req.user.userId, limit) });
    },
};
