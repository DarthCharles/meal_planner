# API reference

[Project documentation](../../README.md) · [Setup](../development/setup.md) · [Postman](../development/postman.md)

The Rails API serves JSON at `http://127.0.0.1:3000` in development.
Authenticated users access recipes and menus within their household.

[`docs/fixtures/`](../fixtures/) holds recorded request and response examples by area. Their IDs and
timestamps are placeholders; [API fixtures](../development/backend.md#api-fixtures)
explains how they are generated and checked.

- [Conventions](#conventions)
- [Authentication](#authentication)
- [Error codes](#error-codes)
- [Signed-in user](#signed-in-user)
- [Household](#household)
- [Realtime](#realtime)
- [Reference data](#reference-data)
- [Meals](#meals)
- [Ingredients](#ingredients)
- [Settings](#settings)
- [Menus](#menus)
- [Scheduled meal changes](#scheduled-meal-changes)
- [Shopping lists](#shopping-lists)
- [Shared shopping checklist](#shared-shopping-checklist)

## Conventions

### Envelope

A successful response puts its payload under `data`. A meal save and an
ingredient merge also return [`warnings`](#recipe-warnings) beside it. A
`204 No Content` response has no body. A failed response puts an `error`
object in place of `data`:

```json
{
  "error": {
    "code": "validation_failed",
    "fields": {
      "name": [{ "code": "taken", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10" }],
      "ingredients[2].unit": [{ "code": "inclusion" }]
    }
  }
}
```

| Field | Description |
| --- | --- |
| `code` | One of the [error codes](#error-codes). It decides the HTTP status. |
| `fields` | Only for `validation_failed`: each rejected field maps to a list of [field errors](#field-errors). A recipe row's field includes the row's index, as in `ingredients[2].unit`. |
| `details` | Data that some codes carry, such as the `meal_ids` of `ingredient_in_use`. Absent otherwise. |

Responses carry no display text. Clients word every message from the codes,
and weekday names, meal types, units, and categories are codes too.

A JSON body with invalid syntax returns Rails' standard `400 Bad Request`.

### Field errors

Each field error has a `code`, and some codes add data:

| `code` | Data | Cause |
| --- | --- | --- |
| `blank` | — | Missing or blank |
| `taken` | `meal_id` or `ingredient_id` | Another record has the same name |
| `too_long` | `count` | Longer than `count` characters |
| `inclusion` | — | Not one of the accepted codes or values |
| `invalid` | — | Malformed value, such as a date, URL, quantity, or weekday list, or any text with a null character (`\u0000`) |
| `not_a_number` | — | Not a number |
| `not_an_integer` | — | A string holding a number with a fraction, such as `"2.5"` |
| `in` | `count`: `{"min", "max"}` | An integer outside the range |
| `greater_than` | `count` | Not greater than `count` |
| `less_than_or_equal_to` | `count` | Greater than `count` |
| `not_found` | — | The referenced record does not exist |
| `archived` | — | The referenced meal is archived |
| `ingredient_id_or_name` | — | A recipe row with both or neither of `ingredient_id` and `name` |
| `package_size_unknown` | — | `package` for an ingredient without a package size |
| `not_monday` | — | A `week_start` that is not a Monday |
| `too_early` | — | A `week_start` before the earliest week that can be planned |

### Values

| Value | Format |
| --- | --- |
| IDs | Lowercase UUIDv7 strings, for example `"0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"`. Any other value in a path or body finds no record. |
| Timestamps | ISO 8601 in UTC with milliseconds, for example `2026-12-07T09:30:00.000Z` |
| Calendar dates | `YYYY-MM-DD` |
| Recipe quantities | Strings: a whole number (`"2"`), a decimal of up to six places (`"0.125"`), or a fraction (`"1/3"`) when no such decimal is exact |
| Shopping amounts | Decimal strings without trailing zeros, for example `"1.5"` or `"400"` |
| Counts (`servings`, `people_count`, `default_people_count`) | Integers from 1 to 100. Requests may also send an integer string such as `"4"`. A missing count, any other type, and a JSON number with a fraction such as `2.5` return `not_a_number`; a string with a fraction returns `not_an_integer`; a count outside the range returns `in`. |
| Weekdays | Lowercase English names, `monday` through `sunday` |

Quantity inputs accept positive numbers, strings with up to six decimal places,
fractions (`1/2`), mixed numbers (`1 1/2`), and the fraction characters
`¼ ½ ¾ ⅓ ⅔ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞`, alone or after a whole number (`1½`, `2 ⅛`).
Fraction denominators go up to 1000. Quantities are stored exactly and must not
exceed `1000000`. Scientific notation is rejected.

### Origins

In development and test, browsers may call the API from `http://localhost`
or `http://127.0.0.1` on any port. `DEV_CLIENT_ORIGIN` adds an exact origin,
which `bin/dev --lan` sets for phone testing. In production, browsers may
call the API from the single exact origin in `CLIENT_ORIGIN`. CORS
preflights can run without a bearer token.
Responses expose the `ETag` header to these origins, so a browser client can
send it back as [`If-None-Match`](#shared-shopping-checklist).
[CORS configuration](../../config/initializers/cors.rb)

## Authentication

Send an Auth0 API access token as `Authorization: Bearer <token>` on every
API request. CORS preflights do not require a token. See
[Auth0 setup](../development/setup.md#configure-auth0) and the
[Postman token flow](../development/postman.md#get-a-development-access-token).

A `401 unauthenticated` response sends `WWW-Authenticate: Bearer` when
no Bearer token was presented, or `WWW-Authenticate: Bearer error="invalid_token"`
when a Bearer token was rejected. The API returns
`503 authentication_unavailable` when Auth0's signing keys are unavailable
and Rails lacks the key needed for the token. Retry after the key service
recovers. Authenticated responses and authentication errors carry
`Cache-Control: no-store`.

Every API route, including [`GET /me`](#get-me) and the reference catalogs,
requires an account. A valid token receives `403 account_required` if its
user, membership, or household is missing or soft-deleted.
Recipes, ingredients, menus, shopping lists, and settings are scoped to
the signed-in user's household. IDs from another household behave exactly
like absent records. Path IDs return the resource-specific `404`. IDs in
request bodies follow each endpoint's existing field errors and other
responses, such as `409 stale_slot` for a mismatched expected meal.

## Error codes

| `code` | Status | Where |
| --- | --- | --- |
| `unauthenticated` | `401` | Missing or invalid bearer access token |
| `account_required` | `403` | The token is valid, but its user, membership, or household is missing or soft-deleted |
| `owner_required` | `403` | A member called an owner-only [household](#household) route |
| `authentication_unavailable` | `503` | The signing key is uncached and Auth0's key service is unavailable |
| `account_service_unavailable` | `503` | The account operation could not complete its Auth0 Management API call |
| `validation_failed` | `422` | Any request with an invalid field; see [Field errors](#field-errors) |
| `database_busy` | `503` | A PostgreSQL lock wait timed out or PostgreSQL rolled back a deadlock. Try again. |
| `meal_not_found` | `404` | [Meals](#meals) |
| `ingredient_not_found` | `404` | [Ingredients](#ingredients) |
| `ingredient_in_use` | `409` | Ingredients |
| `same_ingredient` | `422` | [Merge ingredients](#merge-ingredients) |
| `package_size_required` | `422` | Merge ingredients |
| `menu_not_found` | `404` | [Menus](#menus), scheduled meal changes, shopping lists, and the shared checklist |
| `menu_exists` | `409` | [Generate a menu](#generate-a-menu) |
| `menu_in_past` | `409` | Generate a menu |
| `insufficient_meals` | `422` | Generate a menu |
| `slot_not_found` | `404` | [Scheduled meal changes](#errors) |
| `stale_slot` | `409` | Scheduled meal changes |
| `meal_already_scheduled` | `409` | Scheduled meal changes |
| `invalid_swap` | `422` | Scheduled meal changes |
| `incompatible_meal_type` | `422` | Scheduled meal changes |
| `duplicate_daily_meal` | `422` | Scheduled meal changes |
| `shopping_list_not_found` | `404` | [Shared shopping checklist](#shared-shopping-checklist) |
| `shopping_list_item_not_found` | `404` | Shared shopping checklist |
| `member_not_found` | `404` | The membership is absent from the caller's household or the membership or user is soft-deleted |
| `email_taken` | `409` | Adding a member whose email belongs to an existing Comal user or Auth0 login |
| `cannot_remove_self` | `409` | The owner used the member removal route on their own membership |
| `member_joined` | `409` | A password link was requested after the member's first authenticated request |

## Signed-in user

### `GET /me`

Returns the signed-in user's profile and membership. Takes no request fields.
The `household` object contains the household's `id` and `name` and the
user's `role` (`owner` or `member`). The user's `name` and `email` can be
`null` when the access token omits them.

```json
{
  "data": {
    "user": {
      "id": "0193a1f2-0000-7000-8000-000000000903",
      "name": "Test Cook",
      "email": "cook@example.test",
      "email_verified": true
    },
    "household": {
      "id": "0193a1f2-0000-7000-8000-000000000901",
      "name": "Test household",
      "role": "owner"
    }
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `503` | `authentication_unavailable` | The key needed to verify the token could not be fetched and is uncached. |
| `503` | `database_busy` | The database lock timed out while saving the profile or recording the first sign-in. |

### `DELETE /me`

Deletes the caller's membership, Comal user, and Auth0 login. If the owner
leaves, ownership passes to the active member who joined earliest. If the
caller is the last active member, the API removes each invited member, blocks
the caller's Auth0 login, and soft-deletes the household and the caller's
account. See [Deleting records](database.md#deleting-records) for retention.

Takes no request fields. The response is `204 No Content` with an empty body.

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. |
| `503` | `account_service_unavailable` | The Management API call failed or timed out. The failed step leaves its Comal rows as they were. Completed removals stay completed, and retrying resumes the deletion. |

## Household

### `GET /household`

Returns the caller's household and its members. Takes no request fields.
The member `id` identifies the membership. The owner appears first, followed
by active members in ascending `joined_at` order, then invited members in
creation order. A member is `invited` while `joined_at` is `null`. The first
authenticated request records the join timestamp and the member becomes
`active`. Names and emails can be `null` when the access token omits them.

```json
{
  "data": {
    "id": "0193a1f2-0000-7000-8000-000000000901",
    "name": "Test household",
    "members": [
      {
        "id": "0193a1f2-0000-7000-8000-000000000904",
        "role": "owner",
        "name": "Test Cook",
        "email": "cook@example.test",
        "status": "active",
        "joined_at": "2026-12-04T12:00:00Z"
      },
      {
        "id": "0193a1f2-0000-7000-8000-000000000906",
        "role": "member",
        "name": "Guest Cook",
        "email": "guest@example.test",
        "status": "invited",
        "joined_at": null
      }
    ]
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. |

### `PATCH /household`

Updates the household name. Requires the owner.

| Body field | Rules |
| --- | --- |
| `name` | Required nonblank string. Surrounding whitespace is removed. |

Returns `200 OK` with the [`GET /household` response](#get-household),
including the new name. See the [rename response example](../fixtures/household.json).

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `403` | `owner_required` | The caller is a member. |
| `422` | `validation_failed` | The name is missing, blank, or the wrong type. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. |

### `POST /household/members`

Creates an invited member and issues a single-use password link valid for 24
hours. Requires the owner. Share the link only with the invited member.

| Body field | Rules |
| --- | --- |
| `email` | Required email address with a dotted domain and up to 254 characters. It is trimmed and lowercased. |
| `name` | Required nonblank string of up to 300 characters after trimming. |

Returns `201 Created`.

```json
{
  "data": {
    "member": {
      "id": "0193a1f2-0000-7000-8000-000000000906",
      "name": "Guest Cook",
      "email": "guest@example.test",
      "role": "member",
      "status": "invited",
      "joined_at": null
    },
    "set_password_url": "https://tenant.example.test/lo/reset?ticket=example",
    "expires_at": "2026-12-05T12:00:00Z"
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `403` | `owner_required` | The caller is a member. |
| `409` | `email_taken` | A Comal user, including a soft-deleted user, or an Auth0 login already uses the email. |
| `422` | `validation_failed` | The email or name is missing or malformed. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. |
| `503` | `account_service_unavailable` | The Management API is unavailable, rate-limited, or timed out. Comal creates no member. |

### `POST /household/members/:id/set_password_link`

Issues a new single-use password link valid for 24 hours for an invited
member. Requires the owner. Use the new link in place of earlier links.

| Path field | Rules |
| --- | --- |
| `id` | Membership ID in the caller's household. |

Takes no request body. Returns `200 OK`.

```json
{
  "data": {
    "set_password_url": "https://tenant.example.test/lo/reset?ticket=example",
    "expires_at": "2026-12-05T12:00:00Z"
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `403` | `owner_required` | The caller is a member. |
| `404` | `member_not_found` | The ID is outside the household or the user or membership is absent or soft-deleted. |
| `409` | `member_joined` | The member has already joined. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. |
| `503` | `account_service_unavailable` | The Management API is unavailable, rate-limited, or timed out. |

### `DELETE /household/members/:id`

Deletes another member's Auth0 login, membership, and Comal user. Requires
the owner. The target can be invited or active.

| Path field | Rules |
| --- | --- |
| `id` | Membership ID of another member in the caller's household. |

Takes no request body. The response is `204 No Content` with an empty body.

| Status | Code | When |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer access token is missing or invalid. |
| `403` | `account_required` | The user, membership, or household is missing or soft-deleted. |
| `403` | `owner_required` | The caller is a member. |
| `404` | `member_not_found` | The ID is outside the household or the user or membership is absent or soft-deleted. |
| `409` | `cannot_remove_self` | The owner targeted their own membership. Use [`DELETE /me`](#delete-me) to leave. |
| `503` | `authentication_unavailable` | The key needed to verify the token is unavailable and uncached. |
| `503` | `database_busy` | The database lock timed out. Retrying can complete removal when the Auth0 login is already gone. |
| `503` | `account_service_unavailable` | The Management API is unavailable, rate-limited, or timed out. Comal keeps the membership and user so removal can be retried. |

## Realtime

### `POST /realtime/tickets`

Exchange an [authenticated API request](#authentication) for a one-time
Action Cable ticket. Send no request body. The response is `201 Created`
with `Cache-Control: no-store`.

```json
{
  "data": {
    "ticket": "a1dh9jmgISB2y6Ynnk0upzFGXkZsJYFWBx5dq1iEL-U",
    "expires_at": "2026-12-17T12:00:30.000Z"
  }
}
```

| Field | Description |
| --- | --- |
| `ticket` | A random URL-safe credential for one connection. Keep it private. |
| `expires_at` | 30 seconds after issuance, in UTC ISO 8601 with milliseconds. |

| Status | Code | Cause |
| --- | --- | --- |
| `401` | `unauthenticated` | The bearer token is missing or invalid. |
| `403` | `account_required` | The token's user, membership, or household is missing or soft-deleted. |
| `503` | `authentication_unavailable` | Rails needs a signing key and Auth0's key service is unavailable. |
| `503` | `database_busy` | The database lock timed out or the transaction deadlocked. |

### Connect to Action Cable

Open the API's WebSocket at `/cable?ticket=<ticket>`. A successful connection
consumes the ticket. Request a fresh ticket for every reconnect.

Rails first checks the WebSocket `Origin` against its configured allowlist.
Production accepts the exact `CLIENT_ORIGIN`. Development accepts HTTP
origins on `localhost` or `127.0.0.1` with a port, and the exact
`DEV_CLIENT_ORIGIN` when set. A missing or unlisted origin fails the
handshake with `404` and leaves the ticket unconsumed.

If the ticket transaction times out waiting for a lock or deadlocks, Rails
sends one disconnect frame with reason `database_busy` and `reconnect: true`.
The ticket stays unconsumed.

A missing, malformed, unknown, used, or expired ticket receives the same
Action Cable disconnect frame with reason `unauthorized` and
`reconnect: false`. This includes tickets presented at or after
`expires_at` and tickets whose membership, user, or household is missing
or soft-deleted. Account removal, leaving, and account deletion disconnect
that membership's existing sockets with reason `remote` and
`reconnect: false`, whether the remote broadcast or a checklist delivery
check closes the socket first.

## Reference data

These endpoints return fixed catalogs and take no parameters.

### `GET /units`

Returns the recipe units in display order.

```json
{
  "data": [
    { "code": "g", "position": 0, "dimension": "mass", "base_unit": "g", "factor": 1 },
    { "code": "cup", "position": 6, "dimension": "volume", "base_unit": "ml", "factor": 240 },
    { "code": "package", "position": 8, "dimension": "package", "base_unit": "package", "factor": null }
  ]
}
```

| Codes | `dimension` | `base_unit` | `factor` |
| --- | --- | --- | --- |
| `g`, `kg` | `mass` | `g` | 1, 1000 |
| `ml`, `l`, `teaspoon`, `tablespoon`, `cup` | `volume` | `ml` | 1, 1000, 5, 15, 240 |
| `piece` | `count` | `piece` | 1 |
| `package` | `package` | `package` | `null` |

`factor` converts one unit to its base unit. `package` means one of the
ingredient's packages, so its size comes from the ingredient's
[buying fields](#buying-fields).

### `GET /meal_types`

Returns the meal types in the order a day lists them.

```json
{ "data": [{ "code": "breakfast", "position": 0 }, { "code": "lunch", "position": 1 }, { "code": "dinner", "position": 2 }] }
```

### `GET /shopping_categories`

Returns the grocery departments in display order.

```json
{
  "data": [
    { "code": "produce", "position": 0 },
    { "code": "meat", "position": 1 },
    { "code": "deli", "position": 2 },
    { "code": "dairy_eggs", "position": 3 },
    { "code": "bakery_tortillas", "position": 4 },
    { "code": "pantry", "position": 5 },
    { "code": "frozen", "position": 6 },
    { "code": "uncategorized", "position": 7 }
  ]
}
```

## Meals

A meal is a recipe.

### Meal object

```json
{
  "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10",
  "name": "Tuna salad",
  "instructions": "Mix the ingredients and serve cold.",
  "servings": 2,
  "recipe_url": null,
  "meal_types": ["lunch", "dinner"],
  "preferred_days": [],
  "archived_at": null,
  "ingredients": [
    {
      "id": "0193a1f2-7c4f-7b10-8e2a-6d1c3b9f0a21",
      "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d32",
      "name": "Tuna",
      "quantity": "1",
      "unit": "package",
      "package_name": "can",
      "note": "drained",
      "position": 0
    },
    {
      "id": "0193a1f2-7c4f-7b10-8e2a-6d1c3b9f0a22",
      "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d33",
      "name": "Mayonnaise",
      "quantity": "1/3",
      "unit": "cup",
      "package_name": null,
      "note": null,
      "position": 1
    }
  ]
}
```

| Field | Description |
| --- | --- |
| `instructions` | Preparation text, or `null` |
| `servings` | Number of people the ingredient quantities serve. Shopping lists scale from it. |
| `meal_types` | Meal type codes the meal can fill, in catalog order |
| `preferred_days` | Weekdays the generator prefers, Monday first. An empty array means any day. |
| `archived_at` | When the meal was archived, or `null` |
| `ingredients` | Recipe rows ordered by `position`. A catalog ingredient can appear in several rows. |
| `ingredients[].package_name` | For a row measured in `package`, the ingredient's package name, such as `can`. Otherwise `null`. |

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/meals` | `200` with every meal that is not archived, sorted by name ignoring case and accents. `?archived=true` lists the archived meals instead. |
| `GET` | `/meals/:id` | `200` with one meal, archived or not |
| `POST` | `/meals` | `201` with the created meal and [warnings](#recipe-warnings) |
| `PUT` | `/meals/:id` | `200` with the updated meal and [warnings](#recipe-warnings) |
| `DELETE` | `/meals/:id` | `204` |

`DELETE` archives the meal. An archived meal stays in the menus that schedule
it, but leaves the meal list, generation, and replacement candidates. Archiving
an archived meal changes nothing.

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `meal_not_found` | `GET`, `PUT`, or `DELETE` for an unknown meal |
| `422` | `validation_failed` | `POST` or `PUT` with an invalid field; see [Create and update a meal](#create-and-update-a-meal) |

### Create and update a meal

```json
{
  "name": "Tuna salad",
  "instructions": "Mix the ingredients and serve cold.",
  "servings": 2,
  "recipe_url": null,
  "meal_types": ["lunch", "dinner"],
  "preferred_days": [],
  "ingredients": [
    { "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d32", "quantity": "1", "unit": "package", "note": "drained" },
    { "name": "Mayonnaise", "quantity": "⅓", "unit": "cup", "shopping_category": "pantry" }
  ]
}
```

The body is the whole meal, on create and on update alike. An omitted optional
field takes its empty value: `null` for text, `[]` for arrays.

| Field | Required | Rules |
| --- | --- | --- |
| `name` | Yes | 1 to 120 characters after removing surrounding and repeated spaces. Unique among meals that are not archived, ignoring case and accents. |
| `instructions` | No | Text, or `null`. A blank string is stored as `null`. |
| `servings` | Yes | Integer from 1 to 100 |
| `recipe_url` | No | An `http` or `https` URL of at most 2048 characters, or `null`. A blank string is stored as `null`. |
| `meal_types` | Yes | Nonempty array of codes from `GET /meal_types`. Duplicates are ignored. |
| `preferred_days` | No | Array of weekday names. Duplicates are ignored. `[]` and all seven days both mean any day and are stored as `[]`. |
| `ingredients` | No | The recipe rows, replacing the saved ones |

Each `ingredients` row:

| Field | Rules |
| --- | --- |
| `ingredient_id` or `name` | Exactly one. `ingredient_id` selects a catalog ingredient. `name` matches an ingredient ignoring case, accents, and extra spaces; an unmatched name creates one. |
| `quantity` | Required [quantity](#values) |
| `unit` | Required unit code from `GET /units`, matched ignoring case. `package` needs an ingredient with a package size. |
| `note` | Optional string such as `diced`. A blank string is stored as `null`. |
| `shopping_category` | Optional category for an ingredient the row creates. Ignored otherwise. |

Rows keep the order of the array. An ingredient that a row creates is bought by
the dimension of the row's unit: `weight` for `g` and `kg`, `volume` for the
volume units, and `piece` for `piece`. Several rows with the same new name
create one ingredient, from the first such row. Saving a meal does not change
an existing ingredient.

The meal, its tags, preferred days, recipe rows, and new catalog ingredients
save in one transaction. Any failure returns `422 validation_failed` with
every invalid field, the meal's and every row's, and changes nothing.

| Field key | `code` | Cause |
| --- | --- | --- |
| `name` | `blank` | Missing or blank |
| `name` | `too_long` | Longer than 120 characters |
| `name` | `taken`, with `meal_id` | Another meal that is not archived has the same name |
| `servings` | `not_a_number`, `not_an_integer`, or `in` | Not a [count](#values) from 1 to 100 |
| `recipe_url` | `invalid` or `too_long` | Not an `http` or `https` URL with a host, or longer than 2048 characters |
| `meal_types` | `blank` | Missing, not an array, or `[]` |
| `meal_types` | `inclusion` | A code that is not in `GET /meal_types` |
| `preferred_days` | `invalid` | `null`, not an array, or an unknown name |
| `ingredients` | `invalid` | Not an array of objects |
| `ingredients[i]` | `ingredient_id_or_name` | Both or neither |
| `ingredients[i].ingredient_id` | `not_found` | Not in the catalog |
| `ingredients[i].unit` | `inclusion` | Missing or unknown `unit` |
| `ingredients[i].unit` | `package_size_unknown` | `package` for an ingredient without a package size, including a new one |
| `ingredients[i].quantity` | `invalid` | Missing, not positive, or above `1000000` |
| `ingredients[i].note` | `invalid` | Not a string |
| `ingredients[i].<field>` | The ingredient's [field error](#field-errors) | An ingredient the row creates is invalid, such as `ingredients[i].shopping_category` with `inclusion` |

#### Recipe warnings

A successful save returns the [meal object](#meal-object) in `data` and,
beside it, `warnings`: likely mistakes that do not stop the save. Each warning
has a `code`; rows are indexes into `ingredients`. A recipe with no problems
returns `"warnings": []`.

```json
{
  "warnings": [
    { "code": "unlikely_amount", "row": 1 },
    { "code": "similar_ingredient_created", "row": 2, "ingredient_ids": ["0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d34"] }
  ]
}
```

| `code` | Details | Cause |
| --- | --- | --- |
| `no_ingredients` | | The recipe has no rows. No other warning comes with it. |
| `duplicate_ingredient` | `rows` | These rows use the same ingredient with the same unit and note |
| `unlikely_amount` | `row` | The quantity is outside its unit's likely range: below 1 or above 5000 for `g` and `ml` (0.001 to 5 for `kg` and `l`), above 20 spoons or cups, above 50 pieces, or above 10 packages |
| `similar_ingredient_created` | `row`, `ingredient_ids` | The row created an ingredient whose name, ignoring case and accents, begins with a catalog ingredient's whole name followed by more words, or the reverse, as `Cebolla` and `Cebolla morada`. `ingredient_ids` lists those catalog ingredients by name. |
| `cannot_convert` | `row` | A shopping list cannot count the row in its ingredient's buying unit until the ingredient has the missing equivalence or package size. Ingredients left off shopping lists are skipped. |

## Ingredients

Each household has its own ingredient catalog. Each has a name, a shopping category, and
the buying fields that decide its [shopping list](#shopping-lists) line.

### Ingredient object

```json
{
  "id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d33",
  "name": "Mayonnaise",
  "shopping_category": "pantry",
  "buy_by": "package",
  "package_name": "jar",
  "package_size": "390",
  "package_size_unit": "g",
  "grams_per_piece": null,
  "grams_per_ml": "0.866667",
  "omit_from_shopping_list": false,
  "meals": [{ "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10", "name": "Tuna salad" }]
}
```

`meals` lists the meals that use the ingredient, archived or not, sorted by name
ignoring case and accents. An unused ingredient has `"meals": []`.

#### Buying fields

| Field | Rules |
| --- | --- |
| `buy_by` | `piece`, `weight`, `volume`, or `package`: what the shopping list counts |
| `package_name` | `jar`, `can`, `bag`, `bottle`, `box`, or `package`, matched ignoring case. Required when `buy_by` is `package`. |
| `package_size`, `package_size_unit` | Contents of one package: a positive number up to 1000000 and `g`, `ml`, or `piece`. Send both or neither. |
| `grams_per_piece` | Optional weight of one piece in grams |
| `grams_per_ml` | Optional density in grams per millilitre |
| `omit_from_shopping_list` | `true` keeps the ingredient in recipes and off shopping lists, for staples such as salt. Defaults to `false`. |

Number fields return decimal strings without trailing zeros, or `null`.

### Routes

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| `GET` | `/ingredients` | — | `200` with every ingredient, sorted by name ignoring case and accents |
| `GET` | `/ingredients/:id` | — | `200` with the ingredient |
| `POST` | `/ingredients` | `name`, `buy_by`, optional `shopping_category` and other buying fields | `201` with the ingredient |
| `PATCH` | `/ingredients/:id` | Any of the create fields | `200` with the ingredient |
| `DELETE` | `/ingredients/:id` | — | `204` |
| `POST` | `/ingredients/:id/merge` | `into_id` | `200` with the target ingredient and warnings; see [Merge ingredients](#merge-ingredients) |

Names lose surrounding and repeated spaces and must be unique ignoring case and
accents. `shopping_category` takes a code from `GET /shopping_categories` and
defaults to `uncategorized`. Fields left out of an update keep their values.
Renaming keeps the ID, so every meal, menu, and shopping list preview shows the
new name.

An ingredient used by any recipe row cannot be deleted. Saved shopping
checklists keep their items for a deleted ingredient, with `ingredient_id` set
to `null`.

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `ingredient_not_found` | Unknown ID |
| `409` | `ingredient_in_use` | Deleting an ingredient that recipe rows use; `details.meal_ids` lists their meals, archived or not |
| `422` | `validation_failed` | An invalid field; see below |

| Field key | `code` | Cause |
| --- | --- | --- |
| `name` | `blank` | Blank name |
| `name` | `too_long` | Longer than 120 characters |
| `name` | `taken`, with `ingredient_id` | Another ingredient has the same name |
| `shopping_category` | `inclusion` | Unknown, blank, or `null` category |
| `buy_by` | `inclusion` | Missing or unknown `buy_by` |
| `package_name` | `inclusion` or `blank` | Unknown name, or none while `buy_by` is `package` |
| `package_size`, `package_size_unit` | `blank` | Only one of the two is set |
| `package_size_unit` | `inclusion` | Not `g`, `ml`, or `piece` |
| `package_size`, `grams_per_piece`, `grams_per_ml` | `not_a_number`, `greater_than`, or `less_than_or_equal_to` | Not a positive number up to `1000000` |
| `omit_from_shopping_list` | `inclusion` | Not a JSON `true` or `false` |

### Merge ingredients

`POST /ingredients/:id/merge` with `{"into_id": "<target id>"}` moves every
recipe row of ingredient `:id`, in archived meals too, to the target, then
deletes `:id`. It runs in one transaction.

- The target keeps its name and buying fields. It takes `grams_per_piece` and
  `grams_per_ml` from `:id` only where its own are `null`, and `:id`'s
  `shopping_category` only when its own is `uncategorized`.
- A shared shopping checklist item for `:id` moves to the target unless the
  checklist already has an item for the target. The items left behind keep
  their name, with `ingredient_id` set to `null`.

The response is the target [ingredient object](#ingredient-object) in `data`
and `warnings` beside it. Each warning is `cannot_convert` with `meal_id` and
`row`, the moved row's position in that meal, for a moved row that a shopping
list cannot count in the target's buying unit. A target left off shopping
lists returns `"warnings": []`.

```json
{
  "data": { "id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d33", "name": "Mayonnaise", "...": "..." },
  "warnings": [{ "code": "cannot_convert", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10", "row": 1 }]
}
```

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `ingredient_not_found` | `:id` or `into_id` is unknown |
| `422` | `validation_failed` | `fields.into_id`: `blank` when `into_id` is missing or not a nonblank string |
| `422` | `same_ingredient` | `into_id` is `:id`. This is checked before either ID is looked up, so it also answers an unknown `:id` merged into itself. |
| `422` | `package_size_required` | Rows of `:id` use `package` and the target has no package size; `details.meal_ids` lists their meals |

## Settings

Household settings that apply to every new menu.

### Settings object

```json
{ "default_people_count": 2 }
```

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/settings` | `200` with the settings |
| `PATCH` | `/settings` | `200` with the updated settings |

### Update the settings

| Field | Rules |
| --- | --- |
| `default_people_count` | The `people_count` a new menu starts with. A [count](#values) from 1 to 100; defaults to `1`. A field left out of an update keeps its value. |

| Status | `code` | Cause |
| --- | --- | --- |
| `422` | `validation_failed` | `fields.default_people_count`: `not_a_number`, `not_an_integer`, or `in` for a value that is not a [count](#values) from 1 to 100 |

## Menus

A menu covers one Monday–Sunday week. Each day has one slot for each meal type,
and each slot holds one meal.

### Menu object

```json
{
  "id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f",
  "week_start": "2026-12-07",
  "week_end": "2026-12-13",
  "people_count": 2,
  "created_at": "2026-12-06T06:00:00.000Z",
  "days": [
    {
      "weekday": "monday",
      "date": "2026-12-07",
      "slots": [
        {
          "id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c",
          "meal_type": "lunch",
          "outside_preferred_days": false,
          "meal_type_mismatch": false,
          "meal": {
            "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10",
            "name": "Tuna salad",
            "instructions": "Mix the ingredients and serve cold.",
            "servings": 2,
            "recipe_url": null,
            "meal_types": ["lunch", "dinner"],
            "preferred_days": [],
            "archived_at": null,
            "ingredients": []
          }
        }
      ]
    }
  ]
}
```

| Field | Description |
| --- | --- |
| `week_start`, `week_end` | The week's Monday and Sunday |
| `people_count` | Number of people the menu feeds. Shopping lists scale to it. |
| `days` | All seven days, Monday first, each with its calendar `date` |
| `days[].slots` | The day's slots in meal type order |
| `slots[].id` | ID of the slot. It stays the same when the slot's meal changes. |
| `slots[].meal_type` | The slot's meal type |
| `slots[].outside_preferred_days` | `true` when the meal has preferred days and this day is not one of them |
| `slots[].meal_type_mismatch` | `true` when the meal is no longer tagged for the slot's meal type |
| `slots[].meal` | The [meal object](#meal-object) that fills the slot |

`outside_preferred_days` and `meal_type_mismatch` follow the meal's current tags
and preferences.

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/menus` | `200` with `id`, `week_start`, `week_end`, and `people_count` for every menu, newest week first |
| `GET` | `/menus/:id` | `200` with one menu |
| `POST` | `/menus` | `201` with the [created menu](#generate-a-menu) |
| `PATCH` | `/menus/:id` | `200` with the updated menu |
| `POST` | `/menus/:id/regenerate` | `200` with the [regenerated menu](#generate-a-menu) |
| `GET` | `/home?date=YYYY-MM-DD` | `200` with the [home snapshot](#home-snapshot) |

`PATCH` accepts only `people_count`. A request without it returns the menu
unchanged.

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `menu_not_found` | `GET` or `PATCH /menus/:id` for an unknown menu |
| `422` | `validation_failed` | `PATCH`: `fields.people_count` is `not_a_number`, `not_an_integer`, or `in` for a value that is not a [count](#values) from 1 to 100 |

[Generate a menu](#generate-a-menu) lists the errors of `POST /menus` and
`POST /menus/:id/regenerate`.

### Home snapshot

`GET /home` takes the client's local calendar date. Both weeks come from that
date, not from the server's clock.

```json
{
  "data": {
    "current_week": { "week_start": "2026-12-07", "week_end": "2026-12-13" },
    "current_menu": null,
    "next_week": { "week_start": "2026-12-14", "week_end": "2026-12-20" },
    "next_week_menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f",
    "has_menus": true,
    "has_meals": true
  }
}
```

| Field | Description |
| --- | --- |
| `current_week` | The Monday–Sunday week that contains `date` |
| `current_menu` | The full [menu object](#menu-object) of `current_week`, or `null` |
| `next_week` | The week after `current_week` |
| `next_week_menu_id` | ID of the menu for `next_week`, or `null` |
| `has_menus` | Whether any menu exists |
| `has_meals` | Whether any meal that is not archived exists |

| Status | `code` | Cause |
| --- | --- | --- |
| `422` | `validation_failed` | `fields.date` is `invalid` when `date` is missing or not a `YYYY-MM-DD` calendar date |

### Generate a menu

`POST /menus` plans a new week, and `POST /menus/:id/regenerate` replans an
existing menu.

| Request | Field | Required | Rules |
| --- | --- | --- | --- |
| `POST /menus` | `week_start` | Yes | A Monday as `YYYY-MM-DD`, no earlier than the week containing the day before the server's current date in `APP_TIME_ZONE` (default UTC) |
| `POST /menus/:id/regenerate` | `date` | Yes | The client's local calendar date as `YYYY-MM-DD`. The menu's week must not end before it. |
| Both | `people_count` | No | A [count](#values) from 1 to 100. Without it, a new menu uses the household's [default people count](#settings) and a regenerated menu keeps its own. |

The generator fills every slot with a meal tagged for the slot's meal type,
choosing among meals that are not archived. A meal appears at most once per day
and can repeat on other days. Among the complete schedules, it chooses one that
first schedules the fewest meals outside their preferred days, then repeats
meals the fewest times, and then uses the fewest meals from nearby weeks. A
meal planned in another menu one, two, or three weeks away costs 3, 2, or 1 per
use; when generation replans a week, the meals the menu held before cost 4.
Ties are broken at random. [Menu generation](../concepts/menu-generation.md) explains how
the planner finds this schedule.

A week has at most one menu. Regenerating replans every slot of the menu in
place: the menu keeps its ID and slot IDs are replaced, its shared checklist
keeps its items and checkmarks and may now read `stale`, and the
[checklist channel](#checklist-events) sends `menu_changed`. Generation is
atomic: a failure leaves the menu as it was.

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `menu_not_found` | Regenerating an unknown menu |
| `409` | `menu_exists` | `POST /menus` for a week that has a menu; `details.menu_id` is its ID |
| `409` | `menu_in_past` | Regenerating a menu whose week ends before `date` |
| `422` | `insufficient_meals` | Some day cannot give each meal type a different eligible meal. `details.meal_types` is the first set of meal types, by size and then catalog order, with fewer eligible meals than types; `details.available` is how many it has. |
| `422` | `validation_failed` | `fields.week_start`: `invalid` (missing or not a date), `not_monday`, or `too_early`; `fields.date`: `invalid`; or an invalid `people_count`, with the same field codes as a menu update |

To plan each week on a schedule, see
[Scheduled generation](../development/backend.md#schedule-menu-generation).

## Scheduled meal changes

These endpoints list a slot's options and change which meal fills slots of a
saved menu. A change keeps each slot's `id` and meal type, saves in one
transaction, and returns `200` with the full updated [menu](#menu-object).
After it commits, the [checklist channel](#checklist-events) sends
`menu_changed`.

Every change names the meal the client last saw in each slot it changes. If a
slot now holds another meal, the request fails with `409 stale_slot`, whose
details name the slot and its current meal; reload the menu before retrying.
The slots are found first, then checked for staleness, then against the rules
below. Preferred days do not restrict these changes.

### Slot options

`GET /menus/:menu_id/slots/:id/options`

Returns what the slot accepts, by the same rules as the changes below:
`replacements` are the meals a [replacement](#replace-a-slots-meal) accepts,
sorted by name ignoring case and accents, and `swaps` are the other slots a
[swap](#swap-meals) accepts, by day and then meal type.

```json
{
  "data": {
    "slot_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c",
    "replacements": [
      { "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e12", "name": "Lentil soup", "outside_preferred_days": false }
    ],
    "swaps": [
      {
        "slot_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5d",
        "weekday": "tuesday",
        "date": "2026-12-08",
        "meal_type": "lunch",
        "meal": { "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e11", "name": "Chicken rice" },
        "outside_preferred_days": false,
        "current_meal_outside_preferred_days": true
      }
    ]
  }
}
```

| Field | Description |
| --- | --- |
| `replacements[].outside_preferred_days` | `true` when the meal has preferred days and the slot's day is not one of them |
| `swaps[].outside_preferred_days` | The same flag for the other slot's meal on this slot's day |
| `swaps[].current_meal_outside_preferred_days` | The same flag for this slot's meal on the other slot's day |

### Swap meals

`POST /menus/:menu_id/swaps`

```json
{
  "a": { "slot_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c", "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10" },
  "b": { "slot_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5d", "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e11" }
}
```

Exchanges the meals of slots `a` and `b` of the same menu: each slot receives
the other's meal. The two slots must be different, on different days, and hold
different meals. Each meal must be tagged for its new slot's meal type, and
neither day may then hold the same meal twice. Archived meals can move in a
swap. To put another meal into one slot, [replace it](#replace-a-slots-meal).

### Replace a slot's meal

`PATCH /menus/:menu_id/slots/:id`

```json
{ "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e12" }
```

The meal must exist, must not be archived, must be tagged for the slot's meal
type, and must not appear anywhere in the menu.

### Errors

```json
{ "error": { "code": "stale_slot", "details": { "slot_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e11" } } }
```

| Status | `code` | Endpoints | Cause |
| --- | --- | --- | --- |
| `404` | `menu_not_found` | All | The menu does not exist |
| `404` | `slot_not_found` | All | A slot is not in this menu; `details.slot_id` is the ID sent |
| `409` | `stale_slot` | Swap, replace | A slot's meal differs from `expected_meal_id`; `details.slot_id` and `details.meal_id` give the slot and its current meal |
| `409` | `meal_already_scheduled` | Replace | The meal already appears in the menu; `details.slot_ids` lists its slots |
| `422` | `invalid_swap` | Swap | `details.reason` is `same_slot`, `same_day`, or `same_meal` |
| `422` | `validation_failed` | Swap, replace | Swap: `fields.a` or `fields.b` is `invalid` when it is missing or not an object. Replace: `fields.meal_id` is `not_found` when the incoming meal does not exist, or `archived`. |
| `422` | `incompatible_meal_type` | Swap, replace | A meal is not tagged for its new slot's meal type; `details` gives `slot_id`, `meal_id`, and `meal_type` |
| `422` | `duplicate_daily_meal` | Swap | A day would hold the same meal twice |

## Shopping lists

`GET /menus/:menu_id/shopping_preview` calculates the menu's groceries from its
current meals and ingredients. It saves nothing; to save a list that several
devices share, see the [shared shopping checklist](#shared-shopping-checklist).

```json
{
  "data": {
    "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f",
    "week_start": "2026-12-07",
    "week_end": "2026-12-13",
    "people_count": 2,
    "categories": [{ "code": "produce", "position": 0 }],
    "items": [
      {
        "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d32",
        "name": "Tuna",
        "shopping_category": "pantry",
        "quantity": "2",
        "unit": "package",
        "package_name": "can",
        "needed_quantity": "1.5",
        "needed_unit": "package",
        "leftovers": [],
        "status": "calculated",
        "missing_equivalence": null,
        "meal_ids": ["0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"]
      },
      {
        "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d34",
        "name": "Tomato",
        "shopping_category": "produce",
        "quantity": "2",
        "unit": "piece",
        "package_name": null,
        "needed_quantity": "2",
        "needed_unit": "piece",
        "leftovers": [{ "quantity": "300", "unit": "g" }],
        "status": "partial",
        "missing_equivalence": "grams_per_piece",
        "meal_ids": ["0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"]
      }
    ],
    "meals_without_ingredients": [{ "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e13", "name": "Leftovers" }]
  }
}
```

| Field | Description |
| --- | --- |
| `categories` | The full category catalog, as in `GET /shopping_categories` |
| `items` | One item per ingredient, sorted by category position, then by name ignoring case and accents |
| `items[].quantity`, `unit` | The amount to buy in `g`, `kg`, `ml`, `l`, `piece`, or `package`, or both `null` when nothing converts |
| `items[].package_name` | The ingredient's package name when `unit` is `package`, otherwise `null` |
| `items[].needed_quantity`, `needed_unit` | The amount the recipes need, before rounding up to whole pieces or packages |
| `items[].leftovers` | Amounts that could not convert to `unit`, each in its recipe unit |
| `items[].status` | `calculated`; `approximate` when `grams_per_piece` or `grams_per_ml` took part; `partial` when `leftovers` is not empty |
| `items[].missing_equivalence` | The buying field that would convert the leftovers: `grams_per_piece`, `grams_per_ml`, or `package_size`. Otherwise `null`. |
| `items[].meal_ids` | The scheduled meals that use the ingredient |
| `meals_without_ingredients` | Scheduled meals with no recipe rows, sorted by name |

A missing menu returns `404 menu_not_found`.

### How quantities are calculated

Every scheduled occurrence of a meal contributes each recipe row's quantity
multiplied by `people_count ÷ servings`. Totals for one ingredient are summed
exactly across the whole menu before any rounding. Ingredients with
`omit_from_shopping_list` are left out.

The ingredient's `buy_by` decides the unit to buy: grams for `weight`,
millilitres for `volume`, `piece`, or `package`. Rows convert to it as follows:

- Units of the same dimension convert through the [unit catalog](#get-units).
- Mass and volume convert through `grams_per_ml`; mass and pieces through
  `grams_per_piece`; volume and pieces through both. These conversions make the item `approximate`.
- Rows in `package` count packages directly. Other rows convert to packages
  through `package_size`, and package rows convert to other units the same way.

A row amount that cannot convert stays in `leftovers`, in its own unit.

The total rounds to three decimal places, and never shows less than `0.001`.
Pieces and packages then round up to a whole number, so 1.5 cans to buy is 2.
Grams and millilitres switch to `kg` and `l` from 1000.

## Shared shopping checklist

Starting shopping saves a copy of the menu's calculated list. Every device
reads the same copy and its checkmarks. The copy does not change when the
menu, meals, or ingredients change later; instead, `stale` turns `true` when
the menu's slots, the meals' recipe rows, the ingredients' names, shopping
categories, and buying fields, the meals without ingredients, or the people count would now give a
different list, until a [refresh](#refresh-the-checklist). Reading never
changes the list.

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/menus/:menu_id/shopping_list` | `200` with the list, or `{"data":null}` before shopping starts. `304` with no body when `If-None-Match` matches the list's `ETag`. Sent with `Cache-Control: no-store`. |
| `POST` | `/menus/:menu_id/shopping_list` | `201` with the new list, or `200` with the existing list. No body. |
| `POST` | `/menus/:menu_id/shopping_list/refresh` | `200` with the [refreshed](#refresh-the-checklist) list. No body. |
| `PATCH` | `/menus/:menu_id/shopping_list/items/:id` | `200` with the item and the list's version; see [Check an item](#check-an-item) |

Responses with a list carry an `ETag` made of its `version`, followed by
`-stale` when `stale` is `true`, such as `"3"` or `"3-stale"`. A `GET` whose
`If-None-Match` holds that tag, with or without a `W/` prefix, returns `304`.

```json
{
  "data": {
    "id": "0193a1f4-0a0b-7c0d-8e0f-101112131415",
    "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f",
    "week_start": "2026-12-07",
    "week_end": "2026-12-13",
    "people_count": 2,
    "version": 2,
    "stale": false,
    "categories": [{ "code": "produce", "position": 0 }],
    "items": [
      {
        "id": "0193a1f4-0a0c-7001-8000-000000000001",
        "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d35",
        "name": "Eggs",
        "shopping_category": "dairy_eggs",
        "quantity": "6",
        "unit": "piece",
        "package_name": null,
        "needed_quantity": "6",
        "needed_unit": "piece",
        "leftovers": [],
        "status": "calculated",
        "missing_equivalence": null,
        "meal_ids": ["0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"],
        "in_menu": true,
        "checked_at": "2026-12-07T12:00:00.000Z",
        "checked_quantity": "6",
        "checked_unit": "piece"
      }
    ],
    "meals_without_ingredients": []
  }
}
```

The list has the preview's `week_start`, `week_end`, `people_count`,
`categories`, `meals_without_ingredients`, and item order. Each item stores the
[preview item](#shopping-lists) as it was at the start or the last refresh,
plus its own `id`, `in_menu`, and the checked fields. The item keeps its values
if the ingredient is later renamed, and keeps its name with `ingredient_id` set
to `null` if the ingredient is deleted. `version` starts at 1 and increases with
each change of checkmark and each refresh that changes the list, in the same
transaction.

Checking sets `checked_at` to the server's current UTC time and records the
item's `quantity` and `unit` as `checked_quantity` and `checked_unit`;
unchecking sets all three to `null`. Sending the current state changes nothing
and keeps the timestamp. Concurrent starts produce one list, and concurrent
checks of different items all persist.

### Check an item

`PATCH /menus/:menu_id/shopping_list/items/:id`

```json
{ "checked": true }
```

| Field | Required | Rules |
| --- | --- | --- |
| `checked` | Yes | JSON `true` to check the item, `false` to uncheck it |

The response holds the whole item and the list's `version` after the change:

```json
{
  "data": {
    "item": {
      "id": "0193a1f4-0a0c-7001-8000-000000000001",
      "ingredient_id": "0193a1f2-6a10-7c55-a3d4-1e9b7f2c8d35",
      "name": "Eggs",
      "shopping_category": "dairy_eggs",
      "quantity": "6",
      "unit": "piece",
      "package_name": null,
      "needed_quantity": "6",
      "needed_unit": "piece",
      "leftovers": [],
      "status": "calculated",
      "missing_equivalence": null,
      "meal_ids": ["0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"],
      "in_menu": true,
      "checked_at": "2026-12-07T12:00:00.000Z",
      "checked_quantity": "6",
      "checked_unit": "piece"
    },
    "version": 3
  }
}
```

[Refresh the checklist](#refresh-the-checklist) lists the errors of every
checklist request.

### Refresh the checklist

`POST /menus/:menu_id/shopping_list/refresh` recalculates a stale list from the
menu and merges the new lines into its items. Item IDs and checkmarks survive:

| Line | Item |
| --- | --- |
| Still in the menu | Takes the new values. A checked item whose amount to buy grew past `checked_quantity` is unchecked and keeps `checked_quantity` and `checked_unit`, as is one whose new unit cannot be compared with `checked_unit`. A line with nothing to buy (`quantity` `null`) keeps the check. |
| No longer in the menu | Deleted if unchecked; kept with `in_menu: false` if checked |
| New | Added unchecked with `in_menu: true` |

The list also takes the menu's `people_count` and `meals_without_ingredients`,
its `version` increases by one, and it reads `stale: false`. Refreshing a list
that is not stale changes nothing and sends no event.

```json
{ "error": { "code": "menu_not_found" } }
```

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `menu_not_found` | The menu does not exist, or the menu ID is not a UUID |
| `404` | `shopping_list_not_found` | A refresh or `PATCH` before shopping starts |
| `404` | `shopping_list_item_not_found` | The item is not on this menu's list |
| `422` | `validation_failed` | `fields.checked` is `inclusion`: `checked` is missing or not a JSON boolean |
| `503` | `database_busy` | The database lock timed out or the transaction deadlocked. Try again. |

### Checklist events

On a [ticketed connection](#connect-to-action-cable), subscribe to
`ShoppingListChannel` with the menu's `menu_id`. A malformed, missing, or
foreign household menu ID causes a subscription rejection and the socket
stays open. Rails checks the membership against the primary database on
subscribe and before forwarding each event. Comal subscribes with a fresh
ticket on each connection and polls the checklist endpoint with the last ETag.

Checklist event payloads carry a `type` and `menu_id`. Some events also
carry the new list `version`.

```json
{ "type": "item_changed", "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f", "version": 3, "item": { "id": "0193a1f4-0a0c-7001-8000-000000000001", "checked_at": null } }
```

| `type` | Fields | Sent after | On receipt |
| --- | --- | --- | --- |
| `list_changed` | `version` | Shopping starts, or a refresh changes the list | Read `GET /menus/:menu_id/shopping_list` |
| `item_changed` | `version`, `item` | A checkmark changes. `item` is the whole checklist item, shortened above. | If the local `version` is one less, apply `item`; otherwise read the list |
| `menu_changed` | | Regenerating the menu, or a scheduled meal change | Read the menu and the list again; the list itself is unchanged and may now read `stale` |

Requests that change nothing send no event.
