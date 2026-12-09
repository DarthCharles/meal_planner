# Backend agent instructions

Read the root `AGENTS.md` first. This file is required for backend work because
Rails code spans several sibling directories rather than one backend directory.
All paths below are relative to the repository root.

## Ownership

The backend agent owns `app/`, `config/`, `db/`, `lib/`, `test/`, Rails entry
points and dependency files, and backend development and CI configuration.
It also owns `docs/api.md`, `docs/database.md`, `docs/postman.md` and the
Postman collection in `docs/postman/`, and backend sections of
`docs/development.md`. Feature guides under `docs/features/` and the
documentation index in `README.md` are shared; update the guide for any
backend behavior you change.

The client agent owns `client/` and `docs/client.md`. Coordinate request and
response changes with that agent, including errors, reference data, nested menu
meals, dates, and ingredient payloads. Read `client/AGENTS.md` before making any
client changes yourself.

## Setup and commands

Use Ruby 3.4.12 (declared in `Gemfile`), Bundler, and SQLite. Run from the
repository root:

```bash
bundle install
bin/rails db:prepare
bin/rails server -b 127.0.0.1 -p 3000
bundle exec rails test
bin/rake menu:generate
```

See `docs/development.md` for runtime setup, CI database preparation, and
scheduled menu generation. Client browser tests use mocks and do not verify
Rails integration.

## Patterns

Every backend change follows these patterns, so new code reads like the code
around it. Extend the class that owns a concept instead of adding a parallel
one. If a change needs a pattern that is not listed here, ask the user, then
record the agreed pattern in this section.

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

### Requests and responses

- Read values with the `RequestParams` readers (`integer_param`,
  `boolean_param`, `date_param!`, and the others); `params.permit` is for
  string fields only. Call a reader only when `params.key?` is true, so an
  omitted field keeps its saved value.
- After changing a serializer, [regenerate the client types](../development.md#generated-client-types)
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
  already have run. Update `docs/database.md` with it.
- Unique display names use the `NormalizedName` concern. Meals are archived,
  never deleted.
- `db/development.sqlite3` holds a real recipe book. Run `bin/rails db:backup`
  before anything that drops, rebuilds, or bulk-edits it.

### Errors

- Raise `ApplicationError` through its constructors (`not_found`, `conflict`,
  `invalid`, `unavailable`, `validation_failed`, `invalid_field`), and let
  `RecordInvalid` and `RecordNotFound` propagate. Only `ApplicationController`
  renders errors.
- Errors carry codes and data, never display text. Field codes are Rails
  validation detail codes, keyed by field, with rows as `ingredients[2].unit`.
- Check in this order and write nothing until every check passes: find the
  records, compare what the client last saw (`stale_slot`), apply the rules,
  write. Turn a unique-key race (`RecordNotUnique`) into the matching conflict.
- A new code goes into the [error code table](../api.md#error-codes) and gets
  a controller test and a fixture.

### Transactions and realtime

- A write is one short `Model.transaction`, which the SQLite adapter starts in
  IMMEDIATE mode; read what you check inside it. A database still busy past
  its timeout answers `503 database_busy` once, with no retry loop.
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

### Tests

- Test each rule once, at its layer: models and value objects in
  `test/models/`, rules in `test/services/`, one HTTP example per route and
  error code in `test/controllers/`, cross-cutting flows in
  `test/integration/`. The [test layout](../development.md#rails) lists every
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

### Adding an endpoint

1. Add the route to `config/routes.rb`.
2. Put the rule in a service or query, with service tests.
3. Write a thin controller that uses the `RequestParams` readers.
4. Render through a serializer and add the preload scope it needs.
5. Add a controller test for the success case and each error code.
6. Record the request in `test/integration/api_fixtures_test.rb` and
   regenerate the fixtures.
7. Document it in `docs/api.md`, add a request to the Postman collection, and
   update the affected feature guide.

## Verification expectations

For backend behavior changes, update the appropriate Rails model, controller,
service, or other tests without running them during normal development. Tests
and other automated checks require an explicit user request during active editing
under the root `AGENTS.md` policy. When asked to test, use the smallest relevant test scope and
run commands sequentially. Run the full suite from the repository root only
before committing backend changes or when the user explicitly requests a full run.
A commit request authorizes the required checks; they must pass before committing:

```bash
bundle exec rails test
```

Keep backend coverage in Rails tests. When an API contract changes, provide the
client agent with the final request/response examples and validation results so
its types, API calls, fixtures, and browser tests remain consistent.
