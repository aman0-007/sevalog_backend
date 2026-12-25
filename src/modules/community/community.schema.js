const { z } = require('zod');
const { pageQuery } = require('../../common/schemas');

const feed = z.object({ limit: pageQuery(15, 100).limit });
const leaderboard = z.object({
    type: z.enum(['global', 'city', 'college'], { error: "Invalid leaderboard type. Must be 'global', 'city', or 'college'." }).default('global'),
    limit: pageQuery(10, 100).limit,
});

module.exports = { feed, leaderboard };
