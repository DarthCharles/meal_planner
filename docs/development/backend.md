# Backend guide

[Project documentation](../../README.md)

The backend is a Rails 8.1 API in `app/`, `config/`, `db/`, `lib/`, and
`test/`, backed by PostgreSQL. This guide covers how its code is organized and the
patterns every change follows; [Setup](setup.md) covers installing and running
it, and the [API reference](../reference/api.md) defines what it serves.

- [Commands](#commands)
- [Food list](#food-list)
- [Source layout](#source-layout)
- [Patterns](#patterns)
  - [Cookbook](#cookbook)
- [Tests](#tests)

## Commands

Run from the repository root after [setting up the API](setup.md#set-up-the-api):

| Command | Purpose |
| --- | --- |
| `bin/setup` | Install gems, prepare the databases, and load the listed ingredients in one step |
| `bin/rails server -b 127.0.0.1 -p 3000` | Start the API |
| `bin/dev` | Start the API and the client together |
| `bundle exec rails test` | Run the Rails tests |
| `RAILS_ENV=test bundle exec rails zeitwerk:check` | Check that every file loads under its constant name |
| `bin/rails db:backup` | Copy the development database to `db/backups/` |
| `bin/rails ingredients:load` | Add or update the listed ingredients from `db/foods.csv` |
| `bin/rails ingredients:build` | Rebuild `db/foods.csv` from its source and the USDA files |
| `bin/rake menu:generate` | Create next week's menu for each active household |
| `bin/rails sessions:create EMAIL=address` | Create a development [session for Postman](postman.md#create-a-session) |
| `bin/rails households:restore ID=household-id` | Restore a household during its 30-day grace period |
| `bin/rails households:purge` | Permanently delete households past their grace period |
| `TYPELIZER=1 bin/rails typelizer:types:refresh` | Regenerate the client's response types |
| `FIXTURES=write bundle exec rails test test/integration/api_fixtures_test.rb` | Rewrite the recorded API fixtures |

The real recipes are in the hosted database, which has its own
[backup steps](setup.md#back-up-the-hosted-database). Changes made in development
never reach it. Run `bin/rails db:backup` before anything that drops, rebuilds,
or bulk-edits the development database.

### Back up and restore the database

Back up the development database with:

```bash
bin/rails db:backup
```

The task uses `pg_dump` to write a consistent custom-format archive to
`db/backups/<today>/meal_planner_development.dump`, even while Rails is
running. It checks that `pg_restore --list` can read the archive before
publishing it. Choose a different directory with `DIR=path` to keep an
existing copy. `db/backups/` is ignored by Git, so `git clean -fdX` deletes
it. Keep important copies outside the repository too.

Restore into an empty database. This example creates a separate local
database owned by the app role and applies the whole archive in a single
transaction. Replace `<date>` with the backup's folder. [PostgreSQL restore options](https://www.postgresql.org/docs/18/app-pgrestore.html)

```bash
createdb -h 127.0.0.1 -U meal_planner meal_planner_restore
pg_restore --host=127.0.0.1 --username=meal_planner --dbname=meal_planner_restore \
  --no-owner --no-privileges --single-transaction "db/backups/<date>/meal_planner_development.dump"
```

Check the restored data before pointing the application at it. Run any
pending migrations after configuring the restored database for Rails.

### Schedule menu generation

```bash
bin/rake menu:generate
```

The task creates a menu for the week after today for each active household,
using that household's recipes and default people count. "Today" is the
server's date in `APP_TIME_ZONE`, a time
zone name such as `America/Mexico_City` (default `UTC`). If that week already
has a menu, the task keeps it and prints that it exists. It reports a
generation failure with the household ID, processes the other households,
and exits with an error if any failed. See
[Generate a menu](../reference/api.md#generate-a-menu). The repository does not schedule
the task; run it from the host's scheduler, for example every Sunday
morning.

### Restore and purge households

Restore a household within 30 days of deletion. Replace `household-id` with
the household's ID.

```bash
bin/rails households:restore ID=household-id
```

The task unblocks the remaining Auth0 login, then restores the household,
membership, and user in one database transaction. If the database write
fails, run the same command again. Account deletion can complete when the
owner's Auth0 login is already gone. Restore requires that login to exist
and leaves the household soft-deleted if Auth0 reports it missing.

```bash
bin/rails households:purge
```

Run the purge daily from the host scheduler that runs `menu:generate`.
The host manages both schedules. The purge deletes [expired household
data](../reference/database.md#deleting-records), starting with that
household's Auth0 logins. The task reports the household ID and error code
for each failure, continues with the other households, and exits nonzero if
any failed. A subsequent run can finish those purges.

## Food list

The ingredients every household shares come from two committed files in `db/`.

| File | Contents |
| --- | --- |
| `db/foods_source.csv` | Curated by hand: codes, Spanish and English names, synonyms, store sections, and the USDA record and portion behind each number. No weight or calorie value is typed. A code is never reused or removed. |
| `db/foods.csv` | The built list, with the weight of a cup and a piece and the calories per 100 g. Never edited by hand. |

### Load the list

```bash
bin/rails ingredients:load
```

The task reads `db/foods.csv` and adds or updates the listed ingredients by
code, so their IDs and the recipes that use them stay. It never touches a
household's additions or buying answers, and it can run again safely. It writes
nothing and fails when the file is missing, lacks a column, has an invalid or
repeated row, or lacks a code already loaded.

`bin/setup` runs it, and a deployment [runs it after
migrating](setup.md#databases). An open shopping list shows a corrected listed
name after its next change; a corrected weight that changes a line turns it
stale.

### Build the list

After editing `db/foods_source.csv`, rebuild `db/foods.csv` and review the diff:

```bash
bin/rails ingredients:build
```

The task reads the source file and the CSV downloads of
[USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets): SR Legacy
(April 2018) and FNDDS (October 2024). Unzip them into `tmp/usda/`, or into
another folder named by `USDA_DIR=path`, so that it holds
`FoodData_Central_sr_legacy_food_csv_2018-04/` and
`FoodData_Central_survey_food_csv_2024-10-31/`. It reads `food_portion.csv`
and `food_nutrient.csv` from each and writes only `db/foods.csv`. It reports
every problem at once and writes nothing while there is one. Commit both files
together, then load the list.

## Source layout

| Location | Contents |
| --- | --- |
| `config/routes.rb` | Every API route |
| `app/controllers/` | One controller per resource; `concerns/request_params.rb` holds the parameter readers and `concerns/session_cookies.rb` the sign-in cookies |
| `app/services/` | Services for writes, queries for reads, rule objects, and the menu planner |
| `app/forms/` | Whole-document input: `MealForm`, `AdditionForm`, `BuyingForm`, and `MemberInvitationForm` |
| `app/models/` | Records such as `Ingredient` and `HouseholdIngredient`, value objects, and catalogs; `concerns/normalized_name.rb` handles unique meal names |
| `app/serializers/` | One Alba serializer per response shape |
| `app/errors/` | `ApplicationError` and `DatabaseError`, the shared check for a busy database |
| `app/channels/` | Cable authentication, connection disconnects, and checklist streams |
| `config/initializers/` | `APP_ORIGIN`, Auth0, parameter filtering, and Typelizer |
| `db/migrate/`, `db/schema.rb` | Migrations and the schema they produce; `db/cable_schema.rb` is the Solid Cable database |
| `lib/tasks/`, `lib/database_backup.rb` | Menu generation, household retention, development sessions, database backup, and food list tasks |
| `lib/ingredient_list_build.rb`, `lib/ingredient_load.rb` | Build and load the [food list](#food-list) |
| `test/` | Tests by layer, with helpers in `test/support/` |

### Layers

| Layer | Location | Rule |
| --- | --- | --- |
| Controllers | `app/controllers/` | Parse the request, call one service or query, render the result. No business rules and no queries beyond looking up the resource. |
| Services | `app/services/` | `<Noun>Service` for writes, such as `IngredientService` and `IngredientBuyingService`, and `<Noun>Query` for reads, such as `IngredientsQuery`, one responsibility each. Public methods take keyword arguments with raw client IDs (`menu_id:`), look records up themselves, and return a `Data.define` value such as `Result`. |
| Rule objects | `app/services/` | When a read must list exactly what a write accepts, both use one rule object whose checks return an `ApplicationError` or `nil`, as `MenuSlotRules` does for `MenuSlotEditService` and `SlotOptionsQuery`. |
| Forms | `app/forms/` | Whole-document input, such as `MealForm` and `BuyingForm`: parse every field, collect every error, then write. |
| Models | `app/models/` | Validations, associations, named preload scopes, and small derived values. No HTTP and no broadcasts. |
| Value objects and catalogs | `app/models/` | Plain Ruby such as `Week`, `Quantity`, and `IngredientName`. A fixed list is a frozen catalog (`CODES`, `catalog`, `position`) stored as codes, never a lookup table. |
| Serializers | `app/serializers/` | Alba resources that inherit `ApplicationResource` and are called as `XSerializer.call(object)`, which returns a hash with string keys. One class per response shape, nested ones included, each naming the preload scope it expects. Reuse shared pieces such as `MealReferenceSerializer`, `WeekFields`, and `ShoppingLineFields` instead of rebuilding them. Errors render through `ApplicationErrorSerializer`. Each serializer generates a client type: annotate with `typelize` every block attribute, every `Quantity` amount, every code (with `CodeTypes`), and every attribute of a serializer without a model. |
| Channels | `app/channels/` | Publish checklist events through `ShoppingListChannel` class methods and disconnect memberships through `ApplicationCable::Connection.disconnect_membership`. Channels check subscription and delivery access against the primary database. |

## Patterns

Every backend change follows these patterns, so new code reads like the code
around it. Extend the class that owns a concept instead of adding a parallel
one.

### Authentication

- `ApplicationController` checks the request's `Origin` and then its session,
  before resource lookups. `SessionService` finds the session by the digest of
  its cookie's token through `Session.with_active_account`, which loads the
  session, user, membership, and household in one query, and renews it. The
  [API reference](../reference/api.md#authentication) describes the rules.
- `SessionsController` redirects sign-in results and handles sign-out.
  `SignInService` runs the Auth0 flow and keeps the language in the pending
  sign-in. `UserSyncService` syncs known accounts or provisions a household
  for a new login.
  `AuthenticationService` verifies the ID token with `Auth0KeyCache`.
  `SessionCookies` owns both cookies. Rails stores no Auth0 token.
- `User.with_active_account` and `Membership.active_account` both use the
  user, membership, and household `active` scopes. Household account
  operations and Cable look up active accounts by membership. A connection
  identifies the membership by ID, and the checklist stream reads current
  account state from the primary database without the query cache.
- The controller uses the loaded membership to set `current_household`
  before running the action. Pass `household:` explicitly to
  services, queries, forms, and serializers that need it. Start client ID
  lookups from the household or a parent already found there.
- Send every request to Auth0 through `Auth0Http`, which sets the timeouts and
  raises one error for every network failure.
- Include `AuthenticatedRequests` in Rails request tests to send a stored
  session and Comal's `Origin`, and to stub Auth0. The helper
  creates an owner membership by default. Pass `"Cookie" => nil` for a request
  without a session, or `session_headers(user)` to act as someone else.

### Auth0 Management API

`Auth0ManagementClient` uses a machine-to-machine application with
`create:users`, `update:users`, `delete:users`, and `create:user_tickets`.
Rails reads environment variables first and then the corresponding keys
under `auth0` in encrypted credentials. Production requires both Management
application credentials at boot.

| Environment variable | Credentials key | Purpose |
| --- | --- | --- |
| `AUTH0_MANAGEMENT_CLIENT_ID` | `management_client_id` | Machine-to-machine application ID |
| `AUTH0_MANAGEMENT_CLIENT_SECRET` | `management_client_secret` | Machine-to-machine application secret |
| `AUTH0_DATABASE_CONNECTION` | `database_connection` | Database connection for new logins, default `Username-Password-Authentication` |

Rails uses the existing `issuer` for the Management API domain and the
existing `client_id` for password tickets. Each process keeps its
Management access token in memory behind a mutex and refreshes it shortly
before expiry. HTTP calls use bounded timeouts. See Auth0's
[Create a User](https://auth0.com/docs/api/management/v2/users/post-users) and
[Create a password change ticket](https://auth0.com/docs/api/management/v2/tickets/post-password-change).

#### Recover an orphaned login

If adding a member keeps returning `email_taken`, look for a Comal user
with the email, including soft-deleted users. A sole owner's email stays
reserved until [purge](#restore-and-purge-households) after they delete their
account. Never delete a login in the Auth0 dashboard once it has signed in
to Comal. The Comal user keeps the email and a recreated login gets
`email_in_use`.

When no Comal user holds the email, check the Auth0 dashboard for an orphaned
login. Auth0 may have created it before the create request timed out, or
cleanup may have failed after Rails received its subject. Confirm the login
belongs to the failed invitation and has no Comal user for its issuer and
subject before deleting it in the dashboard. Then have the owner retry.

In a narrow race, a member's sign-in callback can verify their identity
before removal and look up their account after removal commits. That
callback can create a household of their own even though the Auth0 login
has been deleted.

Cleanup logs identify the Auth0 subject and the dashboard action.

- `Auth0 cleanup failed: delete login <subject> in the dashboard` follows a failed invitation.
- `Auth0 cleanup failed: unblock login <subject> in the dashboard` follows a failed household soft delete.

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
- Unique meal names use the `NormalizedName` concern; `Ingredient` folds its two
  names with `IngredientName` itself. Meals are archived, never deleted.
- Listed ingredients are shared by every household. Read ingredients through
  `Ingredient.visible_to(household)`, and additions through
  `household.ingredients`. Read a household's buying answer with
  `household.buying_for`, and save it only with `household.save_buying!`.

### Cookbook

`Cookbook` reads the bilingual starter recipes in `db/cookbook.yml` in file
order. Keep each recipe's code stable. Rows refer to codes in the [food
list](#food-list), which Rails resolves to shared ingredient IDs. Load the
food list before serving the cookbook in a new database.

`CookbookCopyService` holds one household write lock for the batch. It saves
each selection through `MealSaveService#save!` and preloads the created meals
as a group. The catalog records recipes for four people. `Cookbook.scale`
applies the [same quantity rules](../reference/api.md#servings-and-quantities)
to previews and copies. The copy service reads the count after acquiring the
write lock.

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
  write. The household lock keeps the checks true until the write.
- A new code goes into the [error code table](../reference/api.md#error-codes) and gets
  a controller test and a fixture.

### Transactions and realtime

- Use `household.with_write_lock do |transaction|` for each household write.
  Its first statement locks and reloads the household with `FOR NO KEY UPDATE`.
  Fetch and validate the records inside the block. Keep the transaction short
  and make Auth0 Management API calls outside it. Read paths take no write lock.
  [PostgreSQL row locks](https://www.postgresql.org/docs/18/explicit-locking.html#LOCKING-ROWS)
- Emails are unique across households, so the household lock can't prevent
  that race: rescue `RecordNotUnique`. After a failed statement PostgreSQL
  refuses the rest of the transaction. To query again inside it, put the
  failing write in `transaction(requires_new: true)` and rescue outside that
  savepoint. First sign-in looks up the issuer and subject before checking
  who owns the email after a collision. Invitation cleanup preserves a login
  that a concurrent callback has already provisioned.
- JSON endpoints return `503 database_busy` on a lock timeout or deadlock.
  The sign-in callback redirects to `/?sign_in=failed`. The configured lock
  wait is five seconds.
- Broadcast changed data in `transaction.after_commit`. A failed broadcast
  is logged, and the committed change stands.
- The [ticket API](../reference/api.md#realtime) clears
  expired tickets during issuance. Exchange locks the ticket row before
  checking the clock and deletes it on successful consumption.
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
are catalogs in code. Tests build their records with the helpers in
`test/support/`. Cookbook tests build the listed ingredients they need from
`db/foods.csv`. Each test runs in a transaction, except the threaded
PostgreSQL tests, which clean up the records they create.

| Directory | Covers |
| --- | --- |
| `test/models/` | Models and value objects such as `Quantity`, `Week`, and `IngredientName` |
| `test/services/` | Authentication and the Auth0 key cache, planning, slot options and edits, meal saves, the shopping calculator, and the shared list |
| `test/controllers/` | One HTTP example per route and error code |
| `test/channels/` | The Cable connection, checklist subscriptions, and messages |
| `test/integration/` | The account gate and household scoping, an end-to-end shopping flow, and the [API fixtures](#api-fixtures) |
| `test/support/` | Builders, the `AuthenticatedRequests` helper, and `PostgreSQLConcurrency` for tests on separate connections |
| `test/lib/` | Menu generation, household retention, development sessions, database backup, and food list tasks |
| `test/migrations/` | Data migrations, run against the schema before them in a PostgreSQL schema the test rolls back |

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
from its fixture. IDs, timestamps, and credentials in the files use placeholders, so
regenerating gives the same files. After an intended contract change, rewrite
them and review the diff:

```bash
FIXTURES=write bundle exec rails test test/integration/api_fixtures_test.rb
```
