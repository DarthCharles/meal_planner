# 0009. Every environment uses PostgreSQL

[Decision records](README.md)

**Status: accepted.**

## Context

The API and Solid Cable need persistent databases on the host. The previous
SQLite adapter serialized writes for the whole application, which let a
service check state and write without competing requests seeing the same state.

## Decision

Use PostgreSQL 18 in development, tests, CI, and production. Give application
data and Solid Cable separate databases wherever Solid Cable runs.

Not chosen: SQLite in development and tests with PostgreSQL only in
production, because its locking and SQL differ.

Lock the household row first for each household write. This keeps recipes,
menus, shopping lists, and accounts consistent across overlapping writes.
`FOR NO KEY UPDATE` allows foreign-key checks to take key-share locks. Ticket
exchange locks the ticket row before checking expiration.

Not chosen: locking different rows in each service. It allows more writes at
once, but each pair of services needs its own lock order.

## Consequences

- Tests and production use the same database engine and locking behavior.
- Writes in the same household take turns. Other households and ordinary
  reads can proceed while a writer holds that lock.
- See [Transactions and realtime](../development/backend.md#transactions-and-realtime)
  and [Set up PostgreSQL](../development/setup.md#set-up-postgresql).
