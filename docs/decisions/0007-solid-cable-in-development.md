# 0007. Development uses Solid Cable

[Decision records](README.md)

**Status: accepted.**

## Context

The app runs day to day with `bin/dev --lan`, and broadcasts also come from
processes other than the server, such as `bin/rake menu:generate`. The
in-process `async` adapter drops broadcasts from those processes.

## Decision

Development and production both use Solid Cable with a dedicated database.
See [Every environment uses PostgreSQL](0009-postgresql-in-every-environment.md)
for the current database engine.

Not chosen: keeping `async` and relying on polling.

## Consequences

- Broadcasts from any process reach connected clients.
- Development has a second database, prepared by `bin/rails db:prepare`.
