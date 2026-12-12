# 0008. Client response types are generated with Typelizer

[Decision records](README.md)

**Status: accepted.**

## Context

The client declared its own copies of every response shape, which drifted
from the serializers.

## Decision

[Typelizer](https://github.com/skryukov/typelizer) writes one TypeScript type
per Alba serializer into `client/src/api/types/`. Only response types are
generated; request payloads and form state stay hand-written.

Not chosen:

- An OpenAPI spec with `openapi-typescript`: it would also type requests, but
  needs a test DSL or a hand-written spec validated in tests.
- Zod schemas in the client: they validate at runtime, but the shapes would
  still be written on the client side.

## Consequences

- Every response shape needs a serializer, and computed attributes need
  `typelize` annotations.
- CI fails when the committed types differ from the serializers.
- See [Generated client types](../development/backend.md#generated-client-types).
