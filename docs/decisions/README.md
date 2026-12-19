# Decision records

[Project documentation](../../README.md)

Each record explains one choice about how Meal Planner is built and why.

| Number | Decision | Status |
| --- | --- | --- |
| [0001](0001-reference-data-as-ruby-catalogs.md) | Reference data lives in Ruby catalogs, not tables | Accepted |
| [0002](0002-uuidv7-record-ids.md) | Every record has a UUIDv7 ID | Accepted |
| [0003](0003-api-returns-codes-not-text.md) | The API returns codes; the client owns every message | Accepted |
| [0004](0004-archive-meals-instead-of-deleting.md) | Meals are archived instead of deleted | Accepted |
| [0005](0005-client-decides-today.md) | The client's date decides "today" | Accepted |
| [0006](0006-refreshable-shared-shopping-list.md) | The shared shopping list is a refreshable stored copy | Accepted |
| [0007](0007-solid-cable-in-development.md) | Development uses Solid Cable | Accepted |
| [0008](0008-generated-response-types.md) | Client response types are generated with Typelizer | Accepted |
| [0009](0009-postgresql-in-every-environment.md) | Every environment uses PostgreSQL | Accepted |
| [0010](0010-share-local-postgresql-server.md) | Local apps share a PostgreSQL server | Accepted |
