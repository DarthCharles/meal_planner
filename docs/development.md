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
- [Sample data](#sample-data)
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
bin/rails db:seed
bin/rails server -b 127.0.0.1 -p 3000
```

`db:prepare` creates the development database and loads the schema, or runs
pending migrations on an existing database. `db:seed` adds the
[reference data](database.md#reference-data) and sample data. The API listens
on `http://127.0.0.1:3000`.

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

Tests run in one worker. They create their own records, so the test database
must start without sample data. To create or reset it:

```bash
RAILS_ENV=test bundle exec rails db:create db:schema:load
```

Use `db:schema:load` rather than `db:prepare` here: `db:prepare` seeds a new
database, and the seeded ingredients conflict with the ones tests create.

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

## Sample data

`bin/rails db:seed` can run repeatedly; it creates missing records and keeps
existing ones. Besides the reference data, it adds:

- sample meals for breakfast, lunch, and dinner, each with `servings` of 1 and
  recipe rows;
- shopping profiles for demonstration: tuna bought in 140 g cans and mayonnaise
  in 390 g jars;
- two measurement references, each with its source: mayonnaise at 13 g per
  15 ml, from the product label, and a 148 g medium onion;
- a menu for the current week with breakfast, lunch, and dinner on each day.
  Days that already exist keep their meals.

The container sizes are examples, not standard product sizes.

## Scheduled generation

```bash
bin/rake menu:generate
```

The task generates next week's menu like `POST /menus/generate` without a
body, with a people count of 1. If next week already has a menu, the task keeps
it and prints that it exists. See [Generate a menu](api.md#generate-a-menu). The repository does not
schedule the task; run it from the host's scheduler, for example every Sunday
at 06:00 UTC.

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
Action Cable's origin check. Development uses Action Cable's in-process adapter
and production uses Solid Cable. [Origins](api.md#origins)

The API has no login. Keep both the HTTP endpoints and `/cable` behind the
deployment's own access control.

To check realtime after deploying, connect from the client's origin over mobile
data and confirm a `101 Switching Protocols` response and a confirmed
subscription to an existing menu. [Checklist events](api.md#checklist-events)
