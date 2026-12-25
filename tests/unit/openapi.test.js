const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../helpers/env');
const { loadOpenApi } = require('../../src/config/openapi');

const document = loadOpenApi();

/** Every route of the application with its validation schemas. */
const routes = ['public', 'auth', 'volunteer', 'admin'].flatMap((name) =>
    require(`../../src/routes/${name}.routes`)
        .stack.filter((layer) => layer.route)
        .flatMap(({ route }) =>
            Object.keys(route.methods).map((method) => ({
                method,
                path: `/api/${name}${route.path}`.replace(/:(\w+)/g, '{$1}'),
                schemas: Object.assign({}, ...route.stack.map((s) => s.handle.schemas)),
            }))
        )
);

/** Field names of a zod object, also when it is wrapped in preprocess(). */
const fieldNames = (schema) => Object.keys((schema.shape ? schema : schema.def.out).shape).sort();

test('every route is documented, and every documented route exists', () => {
    const inCode = routes.map((r) => `${r.method} ${r.path}`).sort();
    const inDocs = Object.entries(document.paths).flatMap(([path, methods]) => Object.keys(methods).map((m) => `${m} ${path}`)).sort();
    assert.deepEqual(inDocs, inCode);
});

for (const { method, path, schemas } of routes) {
    test(`docs match the validation of ${method.toUpperCase()} ${path}`, () => {
        const docs = document.paths[path][method];
        const documentedBody = Object.keys(docs.requestBody?.content['application/json'].schema.properties || {}).sort();
        assert.deepEqual(documentedBody, schemas.body ? fieldNames(schemas.body) : [], 'request body');
        const parameters = (kind) => (docs.parameters || []).filter((p) => p.in === kind).map((p) => p.name).sort();
        assert.deepEqual(parameters('query'), schemas.query ? fieldNames(schemas.query) : [], 'query');
        assert.deepEqual(parameters('path'), schemas.params ? fieldNames(schemas.params) : [], 'path');
    });
}
