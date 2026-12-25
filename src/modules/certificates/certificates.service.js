const { pool } = require('../../config/database');
const { AppError, notFound } = require('../../common/errors');
const repository = require('./certificates.repository');

const FALLBACK_TITLES = {
    master: 'Overall Master Certificate',
    task: 'Task Contribution Certificate',
    event: 'Community Seva Certificate',
};

const listMine = (userId) => repository.listForUser(pool, userId);

async function getMine(id, userId) {
    const certificate = await repository.findForUser(pool, id, userId);
    if (!certificate) throw notFound('Certificate not found or access denied.');
    return certificate;
}

/** Public lookup by ID. A revoked certificate is reported as revoked, not as unknown. */
async function getVerified(id) {
    const certificate = await repository.findById(pool, id);
    if (!certificate) throw notFound('This certificate ID does not exist in our system.', 'CERTIFICATE_NOT_FOUND');
    if (certificate.revoked_at) throw new AppError(410, 'CERTIFICATE_REVOKED', 'This certificate has been revoked and is no longer valid.');
    return {
        ...certificate,
        title: certificate.event_title || FALLBACK_TITLES[certificate.type],
        volunteer_name: `${certificate.first_name} ${certificate.last_name}`,
    };
}

module.exports = { listMine, getMine, getVerified };
