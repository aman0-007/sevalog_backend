/** Uniform response envelope: { success, message?, data?, ...extra } */
function sendOk(res, { httpStatus = 200, message, data, ...extra } = {}) {
    return res.status(httpStatus).json({
        success: true,
        ...(message ? { message } : {}),
        ...extra,
        ...(data !== undefined ? { data } : {}),
    });
}

function paginationMeta(totalRecords, { limit, offset }) {
    return {
        totalRecords,
        pageSize: limit,
        currentPage: Math.floor(offset / limit) + 1,
        totalPages: Math.ceil(totalRecords / limit),
    };
}

/**
 * Split rows selected with `COUNT(*) OVER() AS full_count` into { rows, total }.
 */
function splitCount(rows) {
    return {
        total: rows.length ? rows[0].full_count : 0,
        rows: rows.map(({ full_count: _ignored, ...rest }) => rest),
    };
}

module.exports = { sendOk, paginationMeta, splitCount };
