# Development guide

[Project documentation](../README.md)

This guide covers setting up, running, testing, and deploying Meal Planner.
[AGENTS.md](../AGENTS.md) covers conventions, agent roles, and when to run checks.

- [Requirements](#requirements)
- [Set up the API](#set-up-the-api)
- [Set up the client](#set-up-the-client)
- [Run API and client together](#run-api-and-client-together)
- [Git hooks](#git-hooks)
- [Tests](#tests)
- [Scheduled generation](#scheduled-generation)
- [Deploy](#deploy)

## Requirements

- Ruby 3.4.12, as set in `Gemfile` and `.ruby-version`
- Bundler 2.7.2, as recorded in `Gemfile.lock`
- Node.js 22.12 or newer and npm. Node 24 is recommended.
- SQLite
- `lsof`, used by `bin/dev`

To install Ruby and Bundler with RVM:

```bash
source "$HOME/.rvm/scripts/rvm"
rvm install 3.4.12
rvm use ruby-3.4.12
gem install bundler -v 2.7.2
```

On macOS, compile Ruby against OpenSSL 3. If RVM selects OpenSSL 1.1, install
`openssl@3` with Homebrew and pass `--with-openssl-dir="$(brew --prefix openssl@3)"`
to `rvm install`.

## Set up the API

From the repository root:

```bash
bundle install
bin/rails db:prepare
bin/rails server -b 127.0.0.1 -p 3000
```

`db:prepare` creates the development databases and loads their schemas, or
runs pending migrations on an existing database. Development uses two SQLite
databases: `db/development.sqlite3` for application data and
`db/development_cable.sqlite3` for Action Cable messages. A new database starts
empty: units, weekdays, and meal types are catalogs in code, and the household
settings row is created on first use. The API listens on
`http://127.0.0.1:3000`.

### Back up and restore the recipe book

Three Rake tasks move the recipes, ingredients, menus, and shopping lists of a
database through a JSON export. Each takes `DIR=path`, which defaults to
`db/backups/<today>/`. `db/backups/` is ignored by Git.

| Task | What it does |
| --- | --- |
| `bin/rails recipes:export` | Copies the database file to `DIR` and writes `recipe-book.json` and `counts.json`. It refuses to replace an export unless `FORCE=1` is set. |
| `bin/rails recipes:review` | Writes `review.md`, a list of duplicates, rows that cannot convert, and other cleanup candidates, and a draft `cleanup.json` with the safe choices preselected. It keeps an existing `cleanup.json`. |
| `bin/rails recipes:import` | Loads `recipe-book.json` into an empty database, applying `cleanup.json`, and checks the resulting row counts |

`cleanup.json` records the edits the import makes: ingredients to create,
delete, merge, rename, or recategorize, buying fields and equivalences, meals to
archive, rename, or strip of instructions, recipe rows to delete or update, and
menus to leave out. It also sets `default_people_count`, which the import
requires, and `export_sha256`, which must match the export it was reviewed
against. The import rejects unknown keys. An ingredient whose buying unit
cannot be decided from its rows is bought by `piece`, and the import prints a
warning naming it.

To rebuild the development database from an export:

```bash
bin/rails db:drop db:prepare
bin/rails recipes:import DIR=db/backups/2026-12-08
```

After changing the Ruby version or gems, stop any running server, select the
pinned Ruby, run `bundle install`, and start the server again. A running
server keeps the Ruby and gems it started with.

## Set up the client

```bash
cd client
npm install
npm run dev
```

Vite serves the client at `http://127.0.0.1:5173/`. The client calls the API
at `VITE_API_URL`, which defaults to `http://127.0.0.1:3000`; copy
`client/.env.example` to `client/.env` to change it. The [client guide](client.md)
lists the client's commands.

## Run API and client together

After installing both sets of dependencies, start both servers from the
repository root:

```bash
bin/dev
```

`Ctrl+C` stops both, and if either server exits, `bin/dev` stops the other.

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_HOST` | `127.0.0.1` | Rails bind address |
| `API_PORT` | `3000` | Rails port |
| `CLIENT_HOST` | `127.0.0.1` | Vite bind address |
| `CLIENT_PORT` | `5173` | Vite port. Vite fails instead of choosing another port. |
| `LAN_IP` | Detected | Address used by `--lan` |

Before starting, `bin/dev` checks both ports. If a process is listening, it
lists the process name, PID, and address and asks whether to terminate it.
Answering `y` sends `SIGTERM` and starts the servers once the ports are free.
Without an interactive terminal, an occupied port stops startup.

### Open the app on a phone

```bash
bin/dev --lan
```

`--lan` binds both servers to the computer's private IPv4 address, points the
client at the API on that address, and allows that client origin in Rails. Open
the printed URL on a phone connected to the same Wi-Fi. If the detected address
is wrong, for example on a computer with several network interfaces, set
`LAN_IP` to the Wi-Fi address.

## Git hooks

Enable the tracked hooks once per clone, from the repository root:

```bash
git config --local core.hooksPath .githooks
```

When a commit stages files under `client/`, the pre-commit hook runs ESLint
with `--fix --max-warnings=0` on the staged JavaScript and TypeScript files, then
Prettier with `--write --ignore-unknown` on the staged client files. It needs the
client dependencies installed. Commits without client files skip it.

The hook stops the commit when:

- a staged client file also has unstaged changes; stage or stash them first;
- ESLint reports an error or warning, or Prettier fails;
- either tool changed a file; review and stage the fixes, then commit again.

The hook never stages changes itself.

## Tests

### Rails

```bash
bundle exec rails test
RAILS_ENV=test bundle exec rails zeitwerk:check
```

Tests run in one worker. Units, weekdays, meal types, and shopping categories
are catalogs in code, so there are no record fixtures; tests create their
records with the builders in `test/support/builders.rb`. Each test runs in a
transaction, except the threaded shopping-list tests, which delete what they
create.

| Directory | Covers |
| --- | --- |
| `test/models/` | Models and value objects such as `Quantity`, `Week`, and `IngredientName` |
| `test/services/` | Planning, slot edits, meal saves, merges, the shopping calculator, and the shared list |
| `test/controllers/` | One HTTP example per route and error code |
| `test/channels/` | Checklist subscriptions and messages |
| `test/integration/` | CORS, an end-to-end shopping flow, and the [API fixtures](#api-fixtures) |
| `test/lib/` | The `menu:generate` task and the recipe book export and import |

To create or reset the test database:

```bash
RAILS_ENV=test bundle exec rails db:create db:schema:load
```

### API fixtures

`docs/fixtures/` holds a request and response example for every route and
error code, generated from the running API. They are JSON, the API's wire
format, and are separate from Rails' YAML record fixtures in `test/fixtures/`,
which this project does not use. `test/integration/api_fixtures_test.rb`
builds a fixed scenario, sends each request, and fails when a response differs
from its fixture. IDs and timestamps in the files are placeholders, so
regenerating gives the same files. After an intended contract change, rewrite
them and review the diff:

```bash
FIXTURES=write bundle exec rails test test/integration/api_fixtures_test.rb
```

### Client

The client's build, type checks, and Playwright browser tests are described in
the [client guide](client.md#browser-tests). Browser tests replace the API with
mocked responses, so they do not exercise Rails.

### Continuous integration

GitHub Actions runs two independent workflows on every push and pull request:

| Workflow | Steps |
| --- | --- |
| `.github/workflows/rails-tests.yml` | Load the schema into a new test database, run `rails test`, run `zeitwerk:check` |
| `.github/workflows/client-tests.yml` | From `client/`: `npm ci`, install Chromium, `npm run build`, `npx tsc -p tsconfig.tests.json`, `npm run test:browser` |

## Scheduled generation

```bash
bin/rake menu:generate
```

The task creates the menu for the week after today, with the household's
default people count. "Today" is the server's date in `APP_TIME_ZONE`, a time
zone name such as `America/Mexico_City` (default `UTC`). If that week already
has a menu, the task keeps it and prints that it exists. See
[Generate a menu](api.md#generate-a-menu). The repository does not schedule
the task; run it from the host's scheduler, for example every Sunday
morning.

## Deploy

### Databases

Production uses two SQLite databases: `production.sqlite3` for application data
and `production_cable.sqlite3` for Action Cable messages. Both live in
`SQLITE_DATABASE_DIRECTORY`, which defaults to `db/`. On hosts where application
files do not persist, point it at a persistent, writable directory, and keep
SQLite's sidecar files (`-wal`, `-shm`) with each database. When moving the
directory, move the existing `production.sqlite3` with it.

```bash
RAILS_ENV=production bin/rails db:prepare
```

This applies application migrations and creates the Cable database.

### Origins and realtime

Serve the API over HTTPS and route WebSocket upgrades at `/cable` to Rails. If
the client is served from another origin, set `CLIENT_ORIGIN` to its exact
origin, such as `https://meals.example.com`. Rails uses it for CORS and for
Action Cable's origin check. Development and production both use Solid Cable,
so broadcasts from any server process reach connected clients. [Origins](api.md#origins)

The API has no login. Keep both the HTTP endpoints and `/cable` behind the
deployment's own access control.

To check realtime after deploying, connect from the client's origin over mobile
data and confirm a `101 Switching Protocols` response and a confirmed
subscription to an existing menu. [Checklist events](api.md#checklist-events)
