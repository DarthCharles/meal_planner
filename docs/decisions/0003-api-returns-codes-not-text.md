# 0003. The API returns codes; the client owns every message

[Decision records](README.md)

**Status: accepted.**

## Context

The client is translated, and messages written on the server would have to
be translated twice or shown in one language.

## Decision

The API returns codes and data, never display text. Errors render as
`{ "error": { "code", "fields", "details" } }`, with statuses mapped in
`ApplicationController`. The client words every code, field error, and
warning in `client/src/i18n/apiMessages.ts`.

## Consequences

- A new error code needs a client message and a row in the
  [error code table](../reference/api.md#error-codes).
