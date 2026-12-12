# 0005. The client's date decides "today"

[Decision records](README.md)

**Status: accepted.**

## Context

The household uses the app in its own time zone, while the server may run in
UTC. A server-side "today" would show the wrong day around midnight.

## Decision

Requests that depend on today, such as Home, send the device's local date.
The server clock is used only where no client exists: the `menu:generate`
task and the earliest plannable week, as `Date.current` in `APP_TIME_ZONE`
(default `UTC`).

Not chosen: UTC everywhere.

## Consequences

- Services take `today:` as an argument, so tests can set it.
- A host that runs `menu:generate` sets `APP_TIME_ZONE` to the household's
  time zone.
