# Backend guide

[Project documentation](../../README.md)

The backend is a Rails 8.1 API in `app/`, `config/`, `db/`, `lib/`, and
`test/`, backed by SQLite. This guide covers how its code is organized and the
patterns every change follows; [Setup](setup.md) covers installing and running
it, and the [API reference](../reference/api.md) defines what it serves.

- [Commands](#commands)
- [Source layout](#source-layout)
- [Patterns](#patterns)
- [Tests](#tests)

## Commands

Run from the repository root after [setting up the API](setup.md#set-up-the-api):

| Command | Purpose |
| --- | --- |
| `bin/setup` | Install gems and prepare the databases in one step |
| `bin/rails server -b 127.0.0.1 -p 3000` | Start the API |
| `bin/dev` | Start the API and the client together |
| `bundle exec rails test` | Run the Rails tests |
| `RAILS_ENV=test bundle exec rails zeitwerk:check` | Check that every file loads under its constant name |
| `bin/rails db:backup` | Copy the development database to `db/backups/` |
| `bin/rake menu:generate` | Create next week's menu for each household |
| `bin/rails households:claim ISSUER=… SUBJECT=…` | Assign the first owner to the migrated household |
| `TYPELIZER=1 bin/rails typelizer:types:refresh` | Regenerate the client's response types |
| `FIXTURES=write bundle exec rails test test/integration/api_fixtures_test.rb` | Rewrite the recorded API fixtures |

`db/development.sqlite3` holds a real recipe book. Run `bin/rails db:backup`
before anything that drops, rebuilds, or bulk-edits it.

### Back up and restore the database

Back up the development database with:

```bash
bin/rails db:backup
```

The task writes a consistent copy of the database to
`db/backups/<today>/development.sqlite3`, even while the server is running,
and checks the copy's integrity. `DIR=path` chooses another directory. It
never replaces an existing copy. `db/backups/` is ignored by Git, so
`git clean -fdX` deletes it; keep important copies outside the repository too.

To restore a copy, stop the server, remove the database's `-wal` and `-shm`
files if present, and copy the backup over the database. Replace `<date>` with
the backup's folder:

```bash
rm -f db/development.sqlite3-wal db/development.sqlite3-shm
cp db/backups/<date>/development.sqlite3 db/development.sqlite3
bin/rails db:migrate
```

`db:migrate` brings a copy made before later migrations up to date.

### Schedule menu generation

```bash
bin/rake menu:generate
```

The task creates a menu for the week after today for each household, using
that household's recipes and default people count. "Today" is the server's date in `APP_TIME_ZONE`, a time
zone name such as `America/Mexico_City` (default `UTC`). If that week already
has a menu, the task keeps it and prints that it exists. It reports a
generation failure with the household ID, processes the other households,
and exits with an error if any failed. See
[Generate a menu](../reference/api.md#generate-a-menu). The repository does not schedule
the task; run it from the host's scheduler, for example every Sunday
morning.

## Source layout

| Location | Contents |
| --- | --- |
| `config/routes.rb` | Every API route |
| `app/controllers/` | One controller per resource; `concerns/request_params.rb` holds the parameter readers |
| `app/services/` | Services for writes, queries for reads, rule objects, and the menu planner |
| `app/forms/` | Whole-document input, such as `MealForm` |
| `app/models/` | Records, value objects, and catalogs; `concerns/normalized_name.rb` handles unique display names |
| `app/serializers/` | One Alba serializer per response shape |
| `app/errors/` | `ApplicationError` |
| `app/channels/` | `ShoppingListChannel` |
| `config/initializers/` | Auth0, CORS, parameter filtering, and Typelizer |
| `db/migrate/`, `db/schema.rb` | Migrations and the schema they produce; `db/cable_schema.rb` is the Solid Cable database |
| `lib/tasks/` | `menu:generate` and `db:backup` |
| `test/` | Tests by layer, with helpers in `test/support/` |

### Layers

| Layer | Location | Rule |
| --- | --- | --- |
| Controllers | `app/controllers/` | Parse the request, call one service or query, render the result. No business rules and no queries beyond looking up the resource. |
| Services | `app/services/` | `<Noun>Service` for writes and `<Noun>Query` for reads, one responsibility each. Public methods take keyword arguments with raw client IDs (`menu_id:`), look records up themselves, and return a `Data.define` value such as `Result`. |
| Rule objects | `app/services/` | When a read must list exactly what a write accepts, both use one rule object whose checks return an `ApplicationError` or `nil`, as `MenuSlotRules` does for `MenuSlotEditService` and `SlotOptionsQuery`. |
| Forms | `app/forms/` | Whole-document input, such as `MealForm`: parse every field, collect every error, then write. |
| Models | `app/models/` | Validations, associations, named preload scopes, and small derived values. No HTTP and no broadcasts. |
| Value objects and catalogs | `app/models/` | Plain Ruby such as `Week`, `Quantity`, and `IngredientName`. A fixed list is a frozen catalog (`CODES`, `catalog`, `position`) stored as codes, never a lookup table. |
| Serializers | `app/serializers/` | Alba resources that inherit `ApplicationResource` and are called as `XSerializer.call(object)`, which returns a hash with string keys. One class per response shape, nested ones included, each naming the preload scope it expects. Reuse shared pieces such as `MealReferenceSerializer`, `WeekFields`, and `ShoppingLineFields` instead of rebuilding them. Errors render through `ApplicationErrorSerializer`. Each serializer generates a client type: annotate with `typelize` every block attribute, every `Quantity` amount, every code (with `CodeTypes`), and every attribute of a serializer without a model. |
| Channels | `app/channels/` | Broadcast only through `ShoppingListChannel` class methods. |

## Patterns

Every backend change follows these patterns, so new code reads like the code
around it. Extend the class that owns a concept instead of adding a parallel
one.

### Authentication

- `ApplicationController` authenticates before resource lookups.
  `AuthenticationService` verifies the bearer token using `Auth0KeyCache`.
  `UserSyncService` converts the verified identity into the controller's
  `current_user`, saving new users and profile changes.
- The controller resolves `current_household` through the user's membership
  before running the action. The [API reference](../reference/api.md#authentication)
  describes the membership requirement. Pass `household:` explicitly to
  services, queries, forms, and serializers that need it. Start client ID
  lookups from the household or a parent already found there.
- Include `AuthenticatedRequests` in Rails request tests to sign local access
  tokens and stub JWKS. Pass a nil Authorization header to exercise a request
  without a token. The helper creates a member by default. Override
  `authenticated_member?` to return false when testing a user without a
  membership or testing first sign-in.

#### Claim the migrated household

After the intended owner signs in and calls `GET /me` to sync their identity,
run:

```bash
bin/rails households:claim ISSUER='https://your-auth0-tenant/' SUBJECT='provider|user-id'
```

Use the exact issuer and subject from the user's Auth0 identity. The task
creates their owner membership on the memberless household. Repeating the
same claim succeeds. A different user cannot claim an occupied household.

### Requests and responses

- Read values with the `RequestParams` readers (`integer_param`,
  `boolean_param`, `date_param!`, and the others); `params.permit` is for
  string fields only. Call a reader only when `params.key?` is true, so an
  omitted field keeps its saved value.
- After changing a serializer, [regenerate the client types](#generated-client-types)
  and commit them with the change; CI fails when they are out of date.
- Render `{ data: … }` through a serializer, adding `warnings` when the service
  returns them. Records raise if rendered directly. Statuses: `201` for create,
  `204` for delete, `200` otherwise.
- Dates that depend on "today" come from the client's `date`. The server clock
  is used only where no client exists (`menu:generate`, the earliest plannable
  week), as `Date.current` in `APP_TIME_ZONE`, passed in as `today:` so tests
  can set it. Week arithmetic lives in `Week`.

### Records and queries

- Look up client-supplied IDs with `find_uuid!`, scoped through the parent, as
  in `list.items.find_uuid!(id)`. The 404 code is the model's `not_found_code`.
- Each reader has a named preload scope on its model (`with_recipe_details`
  for `MenuSerializer`). After a write, reload through that scope before
  rendering. List endpoints get a test that the query count does not grow
  with the data (`count_selects`).
- New tables take their UUIDv7 `id` from `ApplicationRecord` and have
  timestamps; join tables use composite keys without timestamps. The database
  enforces column rules with `NOT NULL`, check constraints for codes and
  ranges, and foreign keys that cascade or restrict. Rules that span tables
  live in the application.
- A schema change is a new migration; never edit a migration that may
  already have run. Update `docs/reference/database.md` with it.
- Unique display names use the `NormalizedName` concern. Meals are archived,
  never deleted.
- `db/development.sqlite3` holds a real recipe book. Run `bin/rails db:backup`
  before anything that drops, rebuilds, or bulk-edits it.

### Errors

- Raise `ApplicationError` through its constructors (`not_found`, `conflict`,
  `invalid`, `unauthenticated`, `forbidden`, `unavailable`, `validation_failed`,
  `invalid_field`), and let
  `RecordInvalid` and `RecordNotFound` propagate. Only `ApplicationController`
  renders errors.
- Errors carry codes and data, never display text. Field codes are Rails
  validation detail codes, keyed by field, with rows as `ingredients[2].unit`.
- Check in this order and write nothing until every check passes: find the
  records, compare what the client last saw (`stale_slot`), apply the rules,
  write. Turn a unique-key race (`RecordNotUnique`) into the matching conflict.
- A new code goes into the [error code table](../reference/api.md#error-codes) and gets
  a controller test and a fixture.

### Transactions and realtime

- A write is one short `Model.transaction`, which the SQLite adapter starts in
  IMMEDIATE mode; read what you check inside it. A database still busy past
  its timeout answers `503 database_busy` once, with no retry loop. Read
  paths run without a write transaction.
- Broadcast in `transaction.after_commit`, never inline, and send nothing when
  nothing changed. A failed broadcast is logged; the change stands.
- Every change to the shared shopping list increases its `version`.
- Inject randomness as `random:` so tests can seed it.

### Comments

- Start each class with a comment that says what it does, and comment a
  method when its rule is not obvious from its name. State current behavior
  and the reason for it.
- Do not cite decision IDs, milestone labels (`D41`, `BE5`), or
  `docs/plans/`: plans are local and not in the repository.

### Generated client types

`client/src/api/types/` holds one TypeScript type per serializer in
`app/serializers/`, plus `Enums.ts` for the code sets and an `index.ts`.
[Typelizer](https://github.com/skryukov/typelizer) writes them from the
serializers and the database schema; the files are committed and never edited
by hand. `config/initializers/typelizer.rb` sets the output.

While `bin/rails server` runs in development, Typelizer writes the types on
the first request after boot and again whenever a serializer changes. To
regenerate every file, from the repository root:

```bash
TYPELIZER=1 bin/rails typelizer:types:refresh
```

Commit the regenerated files with the serializer change. Prettier and ESLint
skip the folder.

### Adding an endpoint

1. Add the route to `config/routes.rb`.
2. Put the rule in a service or query, with service tests.
3. Write a thin controller that uses the `RequestParams` readers.
4. Render through a serializer and add the preload scope it needs.
5. Add a controller test for the success case and each error code.
6. Record the request in `test/integration/api_fixtures_test.rb` and
   regenerate the fixtures.
7. Document it in `docs/reference/api.md`, add a request to the Postman collection, and
   update the affected feature guide.

## Tests

- Test each rule once, at its layer: models and value objects in
  `test/models/`, rules in `test/services/`, one HTTP example per route and
  error code in `test/controllers/`, cross-cutting flows in
  `test/integration/`. The [test layout](#test-layout) lists every
  directory.
- Build records with the `Builders` helpers, not fixtures. Assert errors with
  `assert_error` and `assert_field_error`, time with `travel_to`, and
  broadcasts with `capture_broadcasts`.
- Give each test a distinct failure to catch. Consolidate repeated happy paths
  but keep transactional and validation edge cases. Do not add placeholder
  tests.
- `docs/fixtures/` is the contract the client builds against. After an
  intended contract change, regenerate it with `FIXTURES=write` and review
  the diff.

### Test layout

```bash
bundle exec rails test
RAILS_ENV=test bundle exec rails zeitwerk:check
```

Tests run in one worker. Units, weekdays, meal types, and shopping categories
are catalogs in code, so there are no record fixtures; tests create their
records with the builders in `test/support/builders.rb`. Each test runs in a
transaction, except the threaded shopping-list tests, which delete what they
create.

| Directory | Covers |
| --- | --- |
| `test/models/` | Models and value objects such as `Quantity`, `Week`, and `IngredientName` |
| `test/services/` | Planning, slot options and edits, meal saves, merges, the shopping calculator, and the shared list |
| `test/controllers/` | One HTTP example per route and error code |
| `test/channels/` | Checklist subscriptions and messages |
| `test/integration/` | CORS, an end-to-end shopping flow, and the [API fixtures](#api-fixtures) |
| `test/lib/` | The `menu:generate` and `db:backup` tasks |

To create or reset the test database:

```bash
RAILS_ENV=test bundle exec rails db:create db:schema:load
```

### API fixtures

`docs/fixtures/` holds a request and response example for every route and
error code, recorded from the Rails integration tests. They are JSON, the API's wire
format, and are separate from Rails' YAML record fixtures in `test/fixtures/`,
which this project does not use. `test/integration/api_fixtures_test.rb`
builds a fixed scenario, sends each request, and fails when a response differs
from its fixture. IDs and timestamps in the files are placeholders, so
regenerating gives the same files. After an intended contract change, rewrite
them and review the diff:

```bash
FIXTURES=write bundle exec rails test test/integration/api_fixtures_test.rb
```
