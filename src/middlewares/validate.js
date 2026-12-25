const { badRequest } = require('../common/errors');

/**
 * Validate request parts with zod schemas. Handlers read the parsed result from
 * `req.valid.params`, `req.valid.query` and `req.valid.body`, never the raw input.
 */
function validate(schemas) {
    const middleware = (req, _res, next) => {
        req.valid = req.valid || {};
        for (const [part, schema] of Object.entries(schemas)) {
            const result = schema.safeParse(req[part] ?? {});
            if (!result.success) {
                const errors = result.error.issues.map((i) => ({ field: i.path.join('.') || part, message: i.message }));
                return next(badRequest(errors[0].message, 'VALIDATION_ERROR', errors));
            }
            req.valid[part] = result.data;
        }
        return next();
    };
    middleware.schemas = schemas; // read by the test that keeps docs/openapi in step with the code
    return middleware;
}

module.exports = { validate };
