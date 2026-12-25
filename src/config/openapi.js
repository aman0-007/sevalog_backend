/** Builds the OpenAPI document from docs/openapi/*.yaml. */
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const DOCS_DIR = path.join(__dirname, '../../docs/openapi');
const read = (name) => YAML.parse(fs.readFileSync(path.join(DOCS_DIR, name), 'utf8'));

function loadOpenApi() {
    const document = read('base.yaml');
    document.paths = Object.assign({}, ...['auth', 'public', 'volunteer', 'admin'].map((name) => read(`${name}.yaml`).paths));
    return document;
}

module.exports = { loadOpenApi };
