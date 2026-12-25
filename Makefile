# Shortcuts for development. "make" lists them.
#
# Targets that start with "db-" use the database from .env (your own PostgreSQL).
# Targets that start with "docker-" use the database inside Docker Compose.
.DEFAULT_GOAL := help
.PHONY: help setup dev lint test test-unit test-integration docs \
        db-up db-down db-status db-baseline db-reset db-new db-seed admin \
        docker-up docker-up-web docker-down docker-logs docker-migrate docker-rollback docker-status docker-seed docker-psql docker-wipe

n ?=
COMPOSE := docker compose

help: ## Show this list
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  %-18s %s\n", $$1, $$2}'

setup: ## Install packages and create .env with a random JWT_SECRET
	npm ci
	@test -f .env || { sed "s/^JWT_SECRET=$$/JWT_SECRET=$$(openssl rand -hex 32)/" .env.example > .env && echo "Created .env"; }

dev: ## Start the API and restart it on changes
	npm run dev

lint: ## Check the code style
	npm run lint

test: test-unit test-integration ## Run all tests

test-unit: ## Run the tests that need no database
	npm run test:unit

test-integration: ## Run the API and migration tests (needs PostgreSQL, see TEST_DATABASE_URL)
	npm run test:integration

docs: ## Regenerate API_DOCUMENTATION.md
	npm run doc:generate

db-up: ## Apply pending migrations (n=1 for only the next one)
	node scripts/migrate.js up $(n)

db-down: ## Revert the last migration (n=3 for the last three)
	node scripts/migrate.js down $(n)

db-status: ## Show which migrations are applied
	node scripts/migrate.js status

db-baseline: ## Adopt a database created with the old SQL files (n=2)
	node scripts/migrate.js baseline $(n)

db-reset: ## DELETE ALL DATA and rebuild the schema (needs force=1)
	@test "$(force)" = "1" || { echo "This deletes all data. Run: make db-reset force=1"; exit 1; }
	node scripts/migrate.js reset --force

db-new: ## Create a new migration (name=add_something)
	node scripts/migrate.js create "$(name)"

db-seed: ## Load demo data (never in production)
	npm run db:seed

admin: ## Create an admin or reset their password (set ADMIN_EMAIL, ADMIN_PASSWORD and optionally ADMIN_LEVEL=coordinator)
	npm run admin:create

docker-up: ## Build and start database, migrations, API and mailbox
	$(COMPOSE) up --build -d --wait api mail

docker-up-web: ## The same, plus the website from ../sevalog
	$(COMPOSE) --profile web up --build -d --wait api mail web

docker-down: ## Stop the containers and keep the data
	$(COMPOSE) --profile web down

docker-logs: ## Follow the API log
	$(COMPOSE) logs -f api

docker-migrate: ## Apply pending migrations in Docker
	$(COMPOSE) run --rm --build migrate node scripts/migrate.js up $(n)

docker-rollback: ## Revert the last migration in Docker (n=3 for three)
	$(COMPOSE) run --rm migrate node scripts/migrate.js down $(n)

docker-status: ## Show the applied migrations in Docker
	$(COMPOSE) run --rm migrate node scripts/migrate.js status

docker-seed: ## Load demo data in Docker
	$(COMPOSE) run --rm migrate node scripts/seedDemo.js

docker-psql: ## Open a SQL prompt in the Docker database
	$(COMPOSE) exec db psql -U sevalog sevalog

docker-wipe: ## DELETE the Docker database (needs force=1)
	@test "$(force)" = "1" || { echo "This deletes the Docker database. Run: make docker-wipe force=1"; exit 1; }
	$(COMPOSE) --profile web down -v
