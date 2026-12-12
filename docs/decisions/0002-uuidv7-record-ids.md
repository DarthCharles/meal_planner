# 0002. Every record has a UUIDv7 ID

[Decision records](README.md)

**Status: accepted.**

## Context

Integer keys are guessable and were validated separately in several places,
such as the shopping list channel and the shared-list controller. A future
client might also need to create records before the server sees them.

## Decision

Every table uses a UUIDv7 primary key, assigned by the application with
`SecureRandom.uuid_v7` and stored as text in SQLite. The API accepts only
whole, lowercase UUIDs as record IDs.

Not chosen: integer keys plus a separate public ID.

## Consequences

- IDs are not guessable and still sort by creation time.
- One ID check covers every route, the channel, and client paths.
- See [Database model](../reference/database.md#conventions).
