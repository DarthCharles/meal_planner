# 0010. Local apps share a PostgreSQL server

[Decision records](README.md)

**Status: accepted.**

## Context

One Mac runs several applications. Running a separate PostgreSQL server for
each application adds local services to install and maintain.

## Decision

Share one local server. Give each application a login role and separately
named databases owned by that role. Use the default `public` schema in each
database and revoke public access to the app databases. Hosted applications
use separate PostgreSQL projects.

Not chosen: one database with a schema per application, or a server in
Docker for each one.

## Consequences

- Development applications share one server lifecycle, with separate data
  and credentials.
- Recreating a local database requires restoring its access grants.
- See [Set up PostgreSQL](../development/setup.md#set-up-postgresql).
