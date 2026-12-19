# Backend agent instructions

Read the root `AGENTS.md` first. This file is required for backend work because
Rails code spans several sibling directories rather than one backend directory.
All paths below are relative to the repository root.

## Ownership

The backend agent owns `app/`, `config/`, `db/`, `lib/`, `test/`, Rails entry
points and dependency files, and backend development and CI configuration.
It also owns `docs/development/backend.md`, `docs/reference/api.md`,
`docs/reference/database.md`, `docs/development/postman.md` and the
Postman collection in `docs/postman/`, and backend sections of
`docs/development/setup.md`. Feature guides under `docs/guides/` and the
documentation index in `README.md` are shared; update the guide for any
backend behavior you change.

The client agent owns `client/` and `docs/development/client.md`. Coordinate request and
response changes with that agent, including errors, reference data, nested menu
meals, dates, and ingredient payloads. Read `client/AGENTS.md` before making any
client changes yourself.

## Setup and commands

Use Ruby 3.4.12 (declared in `Gemfile`), Bundler, and PostgreSQL 18. Follow the [database setup](../development/setup.md#set-up-postgresql), then run from the repository root.

```bash
bundle install
bin/rails db:prepare
bin/rails server -b 127.0.0.1 -p 3000
bundle exec rails test
bin/rake menu:generate
```

See `docs/development/setup.md` for runtime setup, CI database preparation, and
scheduled menu generation, and `docs/development/backend.md` for every
command. Client browser tests use mocks and do not verify
Rails integration.

## Patterns

Follow the patterns in the [backend guide](../development/backend.md#patterns)
and its [layers](../development/backend.md#layers). If a change needs a pattern
the guide does not list, ask the user, then record the agreed pattern in the
guide.

## Verification expectations

For backend behavior changes, update the appropriate Rails model, controller,
service, or other tests without running them during normal development. Tests
and other automated checks require an explicit user request during active editing
under the root `AGENTS.md` policy. When asked to test, use the smallest relevant test scope and
run commands sequentially. Run the full suite from the repository root only
before committing backend changes or when the user explicitly requests a full run.
A commit request authorizes the required checks; they must pass before committing:

```bash
bundle exec rails test
```

Keep backend coverage in Rails tests. When an API contract changes, provide the
client agent with the final request/response examples and validation results so
its types, API calls, fixtures, and browser tests remain consistent.
