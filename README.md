# Sevalog API

Backend of the Chembur Samithi seva management system: Node.js 22, Express 5, PostgreSQL 16.
The website lives in the [sevalog](https://github.com/aman0-007/sevalog) repository.

Upgrading an installation from before version 2? Read [docs/UPGRADE.md](docs/UPGRADE.md) first.

## Start

**With Docker** (needs only Docker, Node and make):

```bash
make setup
```
```bash
make docker-up
```
```bash
make docker-seed
```

| Address | What |
| :-- | :-- |
| http://localhost:5000/api/api-docs | API documentation, try requests here |
| http://localhost:8025 | Mailbox that catches every email the API sends |
| http://localhost:3000 | Website, with `make docker-up-web` and the `sevalog` repository next to this one |

`make docker-seed` prints the demo logins.

**Without Docker**: run `make setup`, put your PostgreSQL address into `.env`, then `make db-up`, `make db-seed` and `make dev`.

`make` alone lists every command. Without make, use the npm scripts in `package.json`; they do the same.

## Structure

```
server.js                start and stop
src/app.js               middleware and routes
src/config/              settings (validated at startup), database pool, migration engine, OpenAPI
src/common/              shared helpers: errors, response format, validation blocks, SQL fragments, India time
src/middlewares/         authentication, validation, rate limits, error handling
src/routes/              one file per audience: public, auth, volunteer, admin
src/modules/<name>/      one folder per topic
migrations/              numbered up and down SQL files
docs/openapi/            API documentation, checked against the code by a test
tests/unit, tests/integration
```

Every request takes the same path:

```
route -> authenticate -> validate (*.schema.js) -> controller -> service -> repository -> PostgreSQL
                                                   HTTP only    rules      SQL only
```

- **schema**: what the input may look like (zod). Handlers only see `req.valid`.
- **controller**: turns a request into a service call and the result into a response.
- **service**: business rules and transactions. Throws errors from `src/common/errors.js`.
- **repository**: SQL. The first argument is the pool or a transaction client.
- `*.rules.js`: rules without database access, easy to unit test.

Very simple modules (community, gallery) skip the service. Hours, badges and certificates are calculated by database triggers, see [docs/database-schema.md](docs/database-schema.md).

### Add an endpoint

1. Add the schema, repository, service and controller functions in the module.
2. Add the route in `src/routes/`.
3. Describe it in `docs/openapi/`. The unit tests fail until documentation and code match.
4. Add a test, then run `make docs lint test`.

## Database migrations

Each change is a pair of files, `NNNN_name.up.sql` and `NNNN_name.down.sql`. Applied ones are recorded in the table `schema_migrations`. Every file runs in a transaction: it is applied completely or not at all.

| Task | Your own PostgreSQL | Docker | npm |
| :-- | :-- | :-- | :-- |
| Apply all pending | `make db-up` | `make docker-migrate` | `npm run db:up` |
| Revert the last one | `make db-down` | `make docker-rollback` | `npm run db:down` |
| Revert the last three | `make db-down n=3` | `make docker-rollback n=3` | `npm run db:down -- 3` |
| Show what is applied | `make db-status` | `make docker-status` | `npm run db:status` |
| Create a new pair of files | `make db-new name=add_x` | | `npm run db:create -- add_x` |
| Adopt an old database | `make db-baseline n=2` | | `npm run db:baseline -- 2` |

Never edit a migration that was already applied somewhere; the command refuses to continue when it notices. Add a new one.
Reverting can delete data (0001 deletes everything), so make a backup first: `pg_dump "$DATABASE_URL" -Fc -f backup.dump`.

### From GitHub

*Actions > Database migration > Run workflow*. Choose the database and the command. One-time setup:

1. *Settings > Environments*: create `production` (and `staging`).
2. Add the secret `DATABASE_URL` to it. If the server requires TLS, also add the variable `DB_SSL` with the value `true`.
3. Recommended: add yourself as required reviewer, so every run waits for a confirmation.

GitHub must be able to reach the database. If it only listens on the server itself (recommended), run `npm run db:up` on the server instead.

### With plain SQL

The files are ordinary SQL. Record the change yourself, so the tools know about it:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f migrations/0006_gallery.up.sql -c "INSERT INTO schema_migrations (version, name) VALUES (6, '0006_gallery')"
```
```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f migrations/0006_gallery.down.sql -c "DELETE FROM schema_migrations WHERE version = 6"
```

`schema_migrations` is created by the first `db:up` or `db:baseline`.

## Tests

`make lint test`. The integration tests start the real API against PostgreSQL. They create their own databases, `sevalog_test_*`, on the server in `TEST_DATABASE_URL` (default `postgres://postgres:postgres@localhost:5432/sevalog_test`).

GitHub runs everything on each push (`.github/workflows/ci.yml`): lint, unit tests, documentation check, vulnerability check, API tests, migrations up/down/up, and a start of the complete Docker setup.

## Settings

All settings are described in [.env.example](.env.example). The API refuses to start when a required one is missing, when `JWT_SECRET` is short or publicly known, or when the database cannot be reached.

First admin, or a forgotten admin password:

```bash
ADMIN_EMAIL=you@example.org ADMIN_PASSWORD='a long password' npm run admin:create
```
