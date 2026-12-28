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
| [0011](0011-home-shows-the-week-only.md) | Home shows the week and does not plan or edit it | Accepted |
| [0012](0012-one-tap-meal-picker-dialog.md) | The meal picker is a dialog and saves in one tap | Accepted |
| [0013](0013-no-undo-for-a-recipe-already-scheduled.md) | Undo is not offered when the previous recipe is still in the week | Accepted |
| [0014](0014-archived-recipes-are-not-restored.md) | Archived recipes cannot be restored | Accepted |
| [0015](0015-shared-listed-foods.md) | Households share one list of foods and answer for themselves | Accepted |
| [0016](0016-rails-keeps-the-session.md) | Rails keeps the session, not the browser | Accepted |
| [0017](0017-account-requires-a-household.md) | A Comal account exists only inside a household | Superseded by [0018](0018-every-new-login-gets-its-own-household.md) |
| [0018](0018-every-new-login-gets-its-own-household.md) | Every new login gets its own household | Accepted |
| [0019](0019-households-save-cookbook-copies.md) | Households save their own copies of cookbook recipes | Accepted |
