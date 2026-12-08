# API reference

[Project documentation](../README.md) · [Development guide](development.md) · [Postman](postman.md)

The Rails API serves JSON at `http://127.0.0.1:3000` in development. It has no
authentication: every client reads and writes the same data.

- [Conventions](#conventions)
- [Reference data](#reference-data)
- [Meals](#meals)
- [Ingredients](#ingredients)
- [Menus](#menus)
- [Scheduled meal changes](#scheduled-meal-changes)
- [Shopping lists](#shopping-lists)
- [Shared shopping checklist](#shared-shopping-checklist)
- [Error codes](#error-codes)
- [Origins](#origins)

## Conventions

### Envelope

A successful response puts its payload under `data`. A failed response puts
its messages under `errors`, and some failures also include a stable `code`.

| Error shape | Example | Used for |
| --- | --- | --- |
| Field errors | `{"errors":{"name":["can't be blank"]}}` | Validation failures (`422`) |
| Message | `{"errors":"Menu with id … not found"}` | Missing records, generation failures, deletion conflicts |
| Coded | `{"code":"stale_assignment","errors":{"assignments":["…"]}}` | Scheduled meal changes and the shared checklist; see [Error codes](#error-codes) |

Messages are for display and change with the language. Clients branch on the
HTTP status, the field key, or `code`.

A JSON body with invalid syntax returns Rails' standard `400 Bad Request`.

### Language

Send `Accept-Language` to choose English (`en`) or Spanish (`es`). Regional
tags such as `es-MX` and quality weights are honored. Any other language falls
back to English. Every response includes `Content-Language` and
`Vary: Accept-Language`.

The language affects error messages only. Codes, weekday names, meal types,
unit codes, category codes, and user-entered text are the same in every
language; clients translate their labels.

### Values

| Value | Format |
| --- | --- |
| IDs | Lowercase UUIDv7 strings, for example `"0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10"`. Any other value in a path or body finds no record. |
| Timestamps | ISO 8601 in UTC with milliseconds, for example `2026-12-07T09:30:00.000Z` |
| Calendar dates | `YYYY-MM-DD` |
| Recipe quantities | Strings: a whole number (`"2"`), a decimal of up to six places (`"0.125"`), or a fraction (`"1/3"`) when no such decimal is exact |
| Shopping amounts | Decimal strings without trailing zeros, for example `"1.5"` or `"400"` |
| Counts (`servings`, `people_count`) | Integers from 1 to 100. Requests may also send an integer string such as `"4"`. |
| Weekdays | Lowercase English names, `monday` through `sunday` |

Quantity inputs accept positive numbers, strings with up to six decimal places,
fractions (`1/2`), mixed numbers (`1 1/2`), and the fraction characters
`¼ ½ ¾ ⅓ ⅔ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞`, alone or after a whole number (`1½`, `2 ⅛`).
Fraction denominators go up to 1000. Quantities are stored exactly and must not
exceed `1000000`. Scientific notation is rejected.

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
| `POST` | `/meals` | `200` with the created meal |
| `PUT`, `PATCH` | `/meals/:id` | `200` with the updated meal |
| `DELETE` | `/meals/:id` | `200` with `{"data":true}` |

`DELETE` archives the meal. An archived meal stays in the menus that schedule
it, but leaves the meal list, generation, and replacement candidates. Archiving
an archived meal changes nothing.

An unknown meal returns `404` with `{"errors":"Meal with id … not found"}`.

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

| Field | Create | Update | Rules |
| --- | --- | --- | --- |
| `name` | Required | Optional | 1 to 120 characters after removing surrounding and repeated spaces. Unique among meals that are not archived, ignoring case and accents. |
| `instructions` | Optional | Optional | Text, or `null`. A blank string is stored as `null`. |
| `servings` | Required | Optional | Integer from 1 to 100 |
| `recipe_url` | Optional | Optional | An `http` or `https` URL of at most 2048 characters, or `null`. A blank string is stored as `null`. |
| `meal_types` | Required | Optional | Nonempty array of codes from `GET /meal_types`; replaces the tags. Duplicates are ignored. |
| `preferred_days` | Optional | Optional | Array of weekday names; replaces the preferences. Duplicates are ignored. `[]` and all seven days both mean any day and are stored as `[]`. |
| `ingredients` | Optional | Optional | Replaces every recipe row. `[]` removes them. |

Omitting a field on update keeps its saved value.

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
create one ingredient. Saving a meal does not change an existing ingredient.

The meal, its tags, preferred days, recipe rows, and new catalog ingredients
save in one transaction. Any failure returns `422` and changes nothing.

| Field key | Message (English) | Cause |
| --- | --- | --- |
| `name` | `can't be blank` | Missing on create, or blank |
| `name` | `is too long (maximum is 120 characters)` | Longer than 120 characters |
| `name` | `has already been taken` | Another meal that is not archived has the same name |
| `servings` | `must be an integer`, `is not included in the list`, or `is not a number` | Missing, outside 1 to 100, fractional, or not a number |
| `recipe_url` | `is invalid` | Not an `http` or `https` URL with a host |
| `meal_types` | `can't be blank` | Missing on create, or `[]` |
| `meal_types` | `contains an unknown meal type` | A code that is not in `GET /meal_types` |
| `preferred_days` | `must be an array of weekday names` | `null`, not an array, or an unknown name |
| `ingredients` | `must be an array` | Not an array of objects |
| `ingredients` | `must use either ingredient_id or name` | Both or neither |
| `ingredients` | `contains an unknown ingredient` | `ingredient_id` not in the catalog |
| `ingredients` | `contains an unknown unit` | Missing or unknown `unit` |
| `ingredients` | `contains a quantity that is not a positive number up to 1000000` | Missing or invalid `quantity` |
| `ingredients` | `counts packages of an ingredient whose package size is not set` | `package` for an ingredient without a package size, including a new one |
| `ingredients` | A sentence naming the invalid value, such as `Shopping category is not a valid shopping category` | Another invalid row value |

## Ingredients

Ingredients form one shared catalog. Each has a name, a shopping category, and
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

### Buying fields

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
| `POST` | `/ingredients` | `name`, `buy_by`, optional `shopping_category` and other buying fields | `201` with the ingredient |
| `PUT`, `PATCH` | `/ingredients/:id` | Any of the create fields | `200` with the ingredient |
| `DELETE` | `/ingredients/:id` | — | `200` with `{"data":true}` |

Names lose surrounding and repeated spaces and must be unique ignoring case and
accents. `shopping_category` takes a code from `GET /shopping_categories` and
defaults to `uncategorized`. Fields left out of an update keep their values.
Renaming keeps the ID, so every meal, menu, and shopping list preview shows the
new name.

An ingredient used by any recipe row cannot be deleted. Saved shopping
checklists keep their items for a deleted ingredient, with `ingredient_id` set
to `null`.

| Status | Body | Cause |
| --- | --- | --- |
| `404` | `{"errors":"Ingredient not found"}` | Unknown ID on update or delete |
| `422` | `{"errors":{"name":["can't be blank"]}}` | Blank name |
| `422` | `{"errors":{"name":["has already been taken"]}}` | Duplicate name |
| `422` | `{"errors":{"shopping_category":["is not a valid shopping category"]}}` | Unknown, blank, or `null` category |
| `422` | `{"errors":{"buy_by":["is not included in the list"]}}` | Missing or unknown `buy_by`; other buying fields report under their own keys |
| `422` | `{"errors":"Cannot delete an ingredient used by meals. Remove it from those meals first."}` | Deleting an ingredient that meals use |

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
      "meals": [
        {
          "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10",
          "name": "Tuna salad",
          "instructions": "Mix the ingredients and serve cold.",
          "servings": 2,
          "recipe_url": null,
          "meal_types": ["lunch", "dinner"],
          "preferred_days": [],
          "archived_at": null,
          "ingredients": [],
          "assignment_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c",
          "meal_type": "lunch",
          "outside_preferred_days": false,
          "meal_type_mismatch": false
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
| `days[].meals` | The [meal object](#meal-object) plus the slot fields below, in meal type order |
| `assignment_id` | ID of the slot. It stays the same when the slot's meal changes. |
| `meal_type` | The slot's meal type |
| `outside_preferred_days` | `true` when the meal has preferred days and this day is not one of them |
| `meal_type_mismatch` | `true` when the meal is no longer tagged for the slot's meal type |

`outside_preferred_days` and `meal_type_mismatch` follow the meal's current tags
and preferences.

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/menus` | `200` with every full menu, newest week first |
| `GET` | `/menus/summaries` | `200` with `id`, `week_start`, `week_end`, and `people_count` for every menu, newest week first |
| `GET` | `/menus/:id` | `200` with one menu |
| `GET` | `/menus/home?date=YYYY-MM-DD` | `200` with the [home snapshot](#home-snapshot) |
| `POST` | `/menus/generate` | `201` with the [generated menu](#generate-a-menu) |
| `PUT`, `PATCH` | `/menus/:id` | `200` with the updated menu |

A missing menu returns `404` with `{"errors":"Menu with id … not found"}`.

`PUT` and `PATCH` accept only `people_count`. A request without it returns the
menu unchanged. An invalid value returns `422` with field errors under
`people_count`.

### Home snapshot

`GET /menus/home` takes the client's local calendar date. A missing or
malformed date returns `422` with `{"errors":"Enter a date in YYYY-MM-DD format."}`.

```json
{
  "data": {
    "current_menu": { "id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f", "week_start": "2026-12-07", "days": [] },
    "next_week": { "week_start": "2026-12-14", "week_end": "2026-12-20" },
    "next_week_menu_id": null,
    "has_saved_menus": true,
    "has_meals": true
  }
}
```

| Field | Description |
| --- | --- |
| `current_menu` | The full menu of the week that contains `date`, or `null` |
| `next_week` | The week the next generation will plan |
| `next_week_menu_id` | ID of the menu for `next_week`, or `null` |
| `has_saved_menus` | Whether any menu exists |
| `has_meals` | Whether any meal that is not archived exists |

### Generate a menu

`POST /menus/generate` plans the week after the one containing the current UTC
date. The body is optional: `{"people_count":4}` sets the people count. Without
it, a week that already has a menu keeps that menu's count, and a new week uses
the household's default people count, which starts at `1`.

The generator fills every slot with a meal tagged for the slot's meal type,
choosing among meals that are not archived. A meal appears at most once per day
and can repeat on other days. Among the complete schedules, it chooses one that
first schedules the fewest meals outside their preferred days and then repeats
meals the fewest times. Ties are broken at random.

A week has at most one menu. Generating replaces the week's menu, including its
shopping checklist, and returns a menu with a new ID. Generation is atomic: a
failure leaves the previous menu in place.

| Status | Body |
| --- | --- |
| `422` | `{"errors":"Cannot complete the menu. Each meal time on a day needs a different eligible recipe."}` |
| `422` | `{"errors":{"people_count":["must be an integer"]}}`, or another message under `people_count` |

`bin/rake menu:generate` runs the same generation without a request body, but
keeps a week that already has a menu instead of replacing it.

## Scheduled meal changes

These endpoints change which meal fills a slot of a saved menu. Each keeps the
slot's `assignment_id` and meal type, saves in one transaction, and returns
`200` with the full updated [menu](#menu-object).

Every request names the meal the client last saw in the slot. If the slot now
holds another meal, the request fails with `409 stale_assignment`; reload the
menu before retrying. Preferred days do not restrict these changes.

### Swap meals

`PATCH /menus/:menu_id/meal_assignments`

```json
{
  "assignments": [
    { "assignment_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5c", "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e11" },
    { "assignment_id": "0193a1f3-1b2d-7001-8abc-0d1e2f3a4b5d", "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e11", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10" }
  ]
}
```

Send two entries to exchange the meals of two slots on different days of the
same menu; each entry's `meal_id` must be the other slot's current meal. Every
ID must be a [UUID](#values). Archived meals can move in a swap. To put another
meal into one slot, [replace it with an unused meal](#replace-a-slot-with-an-unused-meal).

Each incoming meal must be tagged for its new slot's meal type, and its
destination day must not already contain it in another slot.

### List unused meals for a slot

`GET /menus/:menu_id/meal_assignments/:assignment_id/replacement_candidates`

Returns the meals that are not archived, are tagged for the slot's meal type,
and appear nowhere in the menu, sorted by name ignoring case and accents. An
empty result is `{"data":[]}`.

```json
{ "data": [{ "id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e12", "name": "Lentil soup" }] }
```

### Replace a slot with an unused meal

`POST /menus/:menu_id/meal_assignments/:assignment_id/replace_with_unused_meal`

```json
{ "expected_meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e10", "meal_id": "0193a1f2-7c4e-7d3a-9b1e-2f6c8a4d5e12" }
```

Both IDs must be UUIDs. The meal must not be archived, must be tagged for the
slot's meal type, and must not appear anywhere in the menu.

### Errors

All three endpoints use the coded shape with messages under
`errors.assignments`:

```json
{
  "code": "stale_assignment",
  "errors": { "assignments": ["The scheduled meal has changed. Reload the menu and try again."] }
}
```

| Status | `code` | Endpoints | Cause |
| --- | --- | --- | --- |
| `404` | `menu_not_found` | All | The menu does not exist |
| `404` | `assignment_not_found` | All | A slot is not in this menu |
| `409` | `stale_assignment` | `PATCH`, `POST` | A slot's meal differs from `expected_meal_id` |
| `409` | `meal_already_scheduled` | `POST` | The meal already appears in the menu |
| `422` | `invalid_payload` | `PATCH` | Not exactly two entries with three UUIDs each |
| `422` | `duplicate_assignment` | `PATCH` | The same slot appears twice |
| `422` | `invalid_swap` | `PATCH` | Two entries that are not an exchange between different meals on different days |
| `422` | `invalid_assignment_id` | `GET`, `POST` | The path's assignment ID is not a UUID |
| `422` | `invalid_replacement_payload` | `POST` | `expected_meal_id` or `meal_id` is not a UUID |
| `422` | `meal_not_found` | `POST` | The incoming meal does not exist or is archived |
| `422` | `incompatible_meal_type` | `PATCH`, `POST` | The meal is not tagged for the slot's meal type |
| `422` | `duplicate_daily_meal` | `PATCH`, `POST` | The meal is already on the destination day |

## Shopping lists

`GET /menus/:id/shopping_list` calculates the menu's groceries from its current
meals and ingredients. It saves nothing; to save a list that several devices
share, see the [shared shopping checklist](#shared-shopping-checklist).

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

A missing menu returns `404` with `{"errors":"Menu with id … not found"}`.

### How quantities are calculated

Every scheduled occurrence of a meal contributes each recipe row's quantity
multiplied by `people_count ÷ servings`. Totals for one ingredient are summed
exactly across the whole menu before any rounding. Ingredients with
`omit_from_shopping_list` are left out.

The ingredient's `buy_by` decides the unit to buy: grams for `weight`,
millilitres for `volume`, `piece`, or `package`. Rows convert to it as follows:

- Units of the same dimension convert through the [unit catalog](#get-units).
- Mass and volume convert through `grams_per_ml`; mass and pieces through
  `grams_per_piece`. These conversions make the item `approximate`.
- Rows in `package` count packages directly. Other rows convert to packages
  through `package_size`, and package rows convert to other units the same way.

A row amount that cannot convert stays in `leftovers`, in its own unit.

The total rounds to three decimal places, and never shows less than `0.001`.
Pieces and packages then round up to a whole number, so 1.5 cans to buy is 2.
Grams and millilitres switch to `kg` and `l` from 1000.

## Shared shopping checklist

Starting shopping saves a snapshot of the menu's calculated list. Every device
reads the same snapshot and its checkmarks. The snapshot does not change when
the menu, meals, or ingredients change later. Regenerating the menu deletes it.

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/menus/:menu_id/shared_shopping_list` | `200` with the list, or `{"data":null}` before shopping starts. Sent with `Cache-Control: no-store`. |
| `POST` | `/menus/:menu_id/shared_shopping_list` | `201` with the new list, or `200` with the existing list. No body. |
| `PATCH` | `/menus/:menu_id/shared_shopping_list/items/:item_id` | `200` with the item. Body: `{"checked":true}` or `{"checked":false}`. |

```json
{
  "data": {
    "id": "0193a1f4-0a0b-7c0d-8e0f-101112131415",
    "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f",
    "week_start": "2026-12-07",
    "week_end": "2026-12-13",
    "people_count": 2,
    "version": 2,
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
[preview item](#shopping-lists) as it was at the start, plus its own `id`,
`in_menu` (always `true`), and the checked fields. The item keeps its values if
the ingredient is later renamed, and keeps its name with `ingredient_id` set to
`null` if the ingredient is deleted. `version` starts at 1 and increases with
each change of checkmark.

Checking sets `checked_at` to the server's current UTC time and records the
item's `quantity` and `unit` as `checked_quantity` and `checked_unit`;
unchecking sets all three to `null`. Sending the current state changes nothing
and keeps the timestamp. Concurrent starts produce one list, and concurrent
checks of different items all persist.

Errors use the coded shape. `errors` is a string, except for
`invalid_shopping_check`, which puts its message under `errors.checked`.

```json
{ "code": "shopping_menu_not_found", "errors": "This menu is no longer available." }
```

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `shopping_menu_not_found` | The menu does not exist, including after regeneration, or the menu ID is not a UUID |
| `404` | `shopping_list_not_found` | `PATCH` before shopping starts |
| `404` | `shopping_item_not_found` | The item is not on this menu's list |
| `422` | `invalid_shopping_check` | `checked` is missing or not a JSON boolean |
| `503` | `shopping_list_busy` | The database stayed locked after retries; try again |

[Request and response examples](fixtures/shared-shopping-list.json) for every
case are kept as fixtures; the client's browser tests import them.

### Checklist events

Clients can follow a menu's checklist over Action Cable at `/cable` on the API
origin. Subscribe with:

```json
{ "channel": "ShoppingListChannel", "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f" }
```

`menu_id` must be the UUID of an existing menu; otherwise the subscription is
rejected. A menu accepts subscriptions before shopping starts.

After a start, a change of checkmark, or a regeneration that deletes the list
commits, the channel sends:

```json
{ "type": "shopping_list_changed", "menu_id": "0193a1f3-1b2c-7a8d-9e0f-1a2b3c4d5e6f" }
```

The event carries no list data. On receipt, read
`GET /menus/:menu_id/shared_shopping_list`; after a regeneration that read
returns `404 shopping_menu_not_found`. Requests that change nothing send no
event.

## Error codes

Coded errors from every endpoint:

| `code` | Status | Area |
| --- | --- | --- |
| `menu_not_found` | `404` | [Scheduled meal changes](#errors) |
| `assignment_not_found` | `404` | Scheduled meal changes |
| `stale_assignment` | `409` | Scheduled meal changes |
| `meal_already_scheduled` | `409` | Scheduled meal changes |
| `invalid_payload` | `422` | Scheduled meal changes |
| `duplicate_assignment` | `422` | Scheduled meal changes |
| `invalid_swap` | `422` | Scheduled meal changes |
| `invalid_assignment_id` | `422` | Scheduled meal changes |
| `invalid_replacement_payload` | `422` | Scheduled meal changes |
| `meal_not_found` | `422` | Scheduled meal changes |
| `incompatible_meal_type` | `422` | Scheduled meal changes |
| `duplicate_daily_meal` | `422` | Scheduled meal changes |
| `shopping_menu_not_found` | `404` | [Shared shopping checklist](#shared-shopping-checklist) |
| `shopping_list_not_found` | `404` | Shared shopping checklist |
| `shopping_item_not_found` | `404` | Shared shopping checklist |
| `invalid_shopping_check` | `422` | Shared shopping checklist |
| `shopping_list_busy` | `503` | Shared shopping checklist |

## Origins

Browsers may call the API from `http://localhost` or `http://127.0.0.1` on any
port. In development, `DEV_CLIENT_ORIGIN` adds an origin, which `bin/dev --lan`
sets. In production, set `CLIENT_ORIGIN` to the client's exact origin, such as
`https://meals.example.com`. These origins apply to both HTTP requests and
Action Cable; in production Action Cable accepts only `CLIENT_ORIGIN`.
[CORS configuration](../config/initializers/cors.rb)
