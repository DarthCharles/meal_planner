# 0007. Development uses Solid Cable

[Decision records](README.md)

**Status: accepted.**

## Context

The app runs day to day with `bin/dev --lan`, and broadcasts also come from
processes other than the server, such as `bin/rake menu:generate`. The
in-process `async` adapter drops broadcasts from those processes.

## Decision

Development and production both use Solid Cable, with its own SQLite
database (`db/development_cable.sqlite3` in development).

Not chosen: keeping `async` and relying on polling.

## Consequences

- Broadcasts from any process reach connected clients.
- Development has a second database, prepared by `bin/rails db:prepare`.
