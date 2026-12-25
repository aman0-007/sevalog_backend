#!/usr/bin/env node
/** Command line for database migrations. Run without arguments for help. */
const fs = require('fs');
const path = require('path');
const { MIGRATIONS_DIR, loadMigrations, createMigrator } = require('../src/config/migrations');

const HELP = `Usage: node scripts/migrate.js <command>

  up [n]             apply all pending migrations, or only the next n
  down [n]           revert the last migration, or the last n
  status             list migrations and whether they are applied
  baseline <number>  mark migrations up to <number> as applied without running them
  reset --force      revert everything and apply it again (DELETES ALL DATA)
  create <name>      create empty up and down files for a new migration`;

function positiveInteger(value, fallback) {
    if (value === undefined) return fallback;
    if (!/^[1-9]\d*$/.test(value)) throw new Error(`Expected a positive number, got "${value}".`);
    return Number(value);
}

function createFiles(name) {
    const slug = (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!slug) throw new Error('Give the migration a name, for example: create add_event_photos');
    const next = String((loadMigrations().at(-1)?.version || 0) + 1).padStart(4, '0');
    for (const direction of ['up', 'down']) {
        const file = path.join(MIGRATIONS_DIR, `${next}_${slug}.${direction}.sql`);
        fs.writeFileSync(file, `-- ${direction === 'up' ? 'Describe the change' : 'Undo the change made by the up file'}\n`, { flag: 'wx' });
        console.log(`created ${path.relative(process.cwd(), file)}`);
    }
}

async function withMigrator(work) {
    const { Client } = require('pg');
    const { loadDatabaseConfig } = require('../src/config/databaseConfig');
    const client = new Client(loadDatabaseConfig());
    await client.connect();
    try {
        await work(createMigrator(client));
    } finally {
        await client.end();
    }
}

async function main([command, argument]) {
    switch (command) {
        case 'up':
            return withMigrator((m) => m.up(positiveInteger(argument, Infinity)));
        case 'down':
            return withMigrator((m) => m.down(positiveInteger(argument, 1)));
        case 'status':
            return withMigrator(async (m) => {
                for (const { id, appliedAt } of await m.status()) console.log(`${appliedAt ? 'applied' : 'pending'}  ${id}  ${appliedAt?.toISOString() || ''}`);
            });
        case 'baseline':
            if (!argument) throw new Error('Give the last migration the database already contains, for example: baseline 2');
            return withMigrator((m) => m.baseline(positiveInteger(argument)));
        case 'reset':
            if (argument !== '--force') throw new Error('This deletes all data. Add --force if you are sure.');
            return withMigrator(async (m) => {
                await m.down(Infinity);
                await m.up();
            });
        case 'create':
            return createFiles(argument);
        default:
            console.log(HELP);
            if (command && command !== 'help') process.exitCode = 1;
    }
}

main(process.argv.slice(2)).catch((err) => {
    console.error(`[migrate] ${err.message}`);
    process.exit(1);
});
