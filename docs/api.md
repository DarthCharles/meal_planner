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
- [Days](#days)
- [Error codes](#error-codes)
- [Origins](#origins)

## Conventions

### Envelope

A successful response puts its payload under `data`. A failed response puts
its messages under `errors`, and some failures also include a stable `code`.

| Error shape | Example | Used for |
| --- | --- | --- |
| Field errors | `{"errors":{"name":["can't be blank"]}}` | Validation failures (`422`) |
| Message | `{"errors":"Menu with id 9 not found"}` | Missing records, generation failures, deletion conflicts |
| Coded | `{"code":"stale_assignment","errors":{"assignments":["…"]}}` | Scheduled meal changes and the shared checklist; see [Error codes](#error-codes) |

Messages are for display and change with the language. Clients branch on the
HTTP status, the field key, or `code`.

A JSON body with invalid syntax returns Rails' standard `400 Bad Request`.

### Language

Send `Accept-Language` to choose English (`en`) or Spanish (`es`). Regional
tags such as `es-MX` and quality weights are honored. Any other language falls
back to English. Every response includes `Content-Language` and
`Vary: Accept-Language`.

The language affects error messages and generation notices. Codes, weekday
names, meal type descriptions, unit codes, category codes, and user-entered
text are the same in every language; clients translate their labels.

### Values

| Value | Format |
| --- | --- |
| Timestamps | ISO 8601 in UTC with milliseconds, for example `2026-12-07T00:00:00.000Z` |
| Calendar dates | `YYYY-MM-DD`, used by `GET /menus/home` |
| Quantities | Decimal strings, for example `"1.5"` |
| Counts (`servings`, `people_count`) | Positive integers. Requests may also send an integer string such as `"4"`. The maximum is `9223372036854775807`. |
| Weekdays | Lowercase English names, `monday` through `sunday` |

Quantity inputs accept positive decimals as numbers or strings, fractions
(`1/2`), mixed numbers (`1 1/2`), and the fraction characters
`¼ ½ ¾ ⅓ ⅔ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞`, alone or after a whole number (`1½`, `2 ⅛`). They are stored with six decimal places, must stay positive after
rounding, and must not exceed `1000000000`. Scientific notation is rejected.

## Reference data

These endpoints return fixed catalogs and take no parameters.

### `GET /units`

Returns the unit catalog sorted by `code`.

```json
{
  "data": [
    { "code": "can", "name": "cans", "dimension": "package", "canonical_unit": null, "factor": null },
    { "code": "cup", "name": "cups", "dimension": "volume", "canonical_unit": "ml", "factor": "240.0" },
    { "code": "g", "name": "grams", "dimension": "mass", "canonical_unit": "g", "factor": "1.0" }
  ]
}
```

| Codes | `dimension` | `canonical_unit` | `factor` |
| --- | --- | --- | --- |
| `g`, `kg` | `mass` | `g` | 1, 1000 |
| `ml`, `l`, `teaspoon`, `tablespoon`, `cup` | `volume` | `ml` | 1, 1000, 5, 15, 240 |
| `piece` | `count` | `piece` | 1 |
| `jar`, `bag`, `can`, `bottle`, `package` | `package` | `null` | `null` |

`factor` converts one unit to its canonical unit. Containers have no fixed size;
an ingredient's [shopping profile](#ingredient-shopping-profile) can record one.

### `GET /meal_types`

Returns `[description, id]` pairs.

```json
{ "data": [["breakfast", 1], ["lunch", 2], ["dinner", 3]] }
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
  "id": 18,
  "name": "Tuna salad",
  "description": "Mix the ingredients and serve cold.",
  "servings": 2,
  "recipe_url": null,
  "meal_types": ["lunch", "dinner"],
  "preferred_days": [],
  "ingredients": [
    {
      "id": 41,
      "ingredient_id": 23,
      "name": "Tuna",
      "quantity": "1.0",
      "unit": "can",
      "package_quantity": "140.0",
      "package_unit": "g",
      "preparation_note": "drained",
      "position": 0
    },
    {
      "id": 42,
      "ingredient_id": 12,
      "name": "Mayonnaise",
      "quantity": "0.5",
      "unit": "cup",
      "package_quantity": null,
      "package_unit": null,
      "preparation_note": null,
      "position": 1
    }
  ]
}
```

| Field | Description |
| --- | --- |
| `servings` | Number of people the ingredient quantities serve. Shopping lists scale from it. |
| `meal_types` | Meal type descriptions the meal can fill. |
| `preferred_days` | Weekdays the generator prefers, Monday first. An empty array means any day. |
| `ingredients` | Recipe rows ordered by `position`. A catalog ingredient can appear in several rows. |
| `ingredients[].package_quantity`, `package_unit` | Container contents from the ingredient's shopping profile, for rows measured in a container unit whose ingredient is bought by the package with known contents. Otherwise `null`. Read-only. |

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/meals` | `200` with every meal, sorted by case-insensitive name and then ID |
| `GET` | `/meals/:id` | `200` with one meal |
| `POST` | `/meals` | `200` with the created meal |
| `PUT`, `PATCH` | `/meals/:id` | `200` with the updated meal |
| `DELETE` | `/meals/:id` | `200` with `{"data":true}` |

`GET /meals/:id` for a missing meal returns `404` with
`{"errors":"Meal with id 9 not found"}`. `PUT`, `PATCH`, and `DELETE` for a missing
meal return Rails' default `404` response, which does not use the envelope.

Deleting a meal removes its recipe rows, meal type tags, preferred days, and
its assignments in every menu. Catalog ingredients remain.

### Create and update a meal

```json
{
  "name": "Tuna salad",
  "description": "Mix the ingredients and serve cold.",
  "servings": 2,
  "recipe_url": null,
  "meal_type_ids": [2, 3],
  "preferred_days": [],
  "ingredients": [
    { "ingredient_id": 23, "quantity": "1", "unit": "can", "preparation_note": "drained" },
    { "name": "Mayonnaise", "quantity": "1/2", "unit": "cup" }
  ]
}
```

| Field | Create | Update | Rules |
| --- | --- | --- | --- |
| `name` | Required | Optional | Nonblank |
| `description` | Required | Optional | Nonblank |
| `servings` | Required | Optional | Positive integer |
| `recipe_url` | Optional | Optional | Any string or `null`. A blank string is stored as `null`. |
| `meal_type_ids` | Required | Optional | Nonempty array of meal type IDs from `GET /meal_types`; replaces the tags. Omitting the field on update keeps the current tags. |
| `preferred_days` | Optional, defaults to `[]` | Optional | Array of weekday names. Duplicates are ignored. `[]` means any day. |
| `ingredients` | Optional | Optional | Replaces every recipe row. Omitting the field keeps the rows; `[]` removes them. |

Each `ingredients` row:

| Field | Rules |
| --- | --- |
| `ingredient_id` or `name` | Exactly one. `ingredient_id` selects a catalog ingredient. `name` is trimmed and matched case-insensitively; an unmatched name creates a catalog ingredient. |
| `quantity` | Required [quantity](#values) |
| `unit` | Required unit code from `GET /units` |
| `preparation_note` | Optional string. A blank string is stored as `null`. |
| `position` | Optional non-negative integer. Defaults to the row's index. |
| `ingredient_package` | Optional `{ "quantity": "140", "unit": "g" }`. See below. |

`ingredient_package` records how the ingredient is bought while saving the
recipe. The row's `unit` must be a container (`jar`, `bag`, `can`, `bottle`, or
`package`), and the contents need a quantity and a unit of `g`, `kg`, `ml`,
`l`, or `piece`. The row must use `ingredient_id`, or a `name` that creates a
new ingredient in this request. The save sets the ingredient's
[shopping profile](#ingredient-shopping-profile) to that container and size.
If the ingredient already has a package profile with contents, the request must
repeat the same container and size; to change them, use the shopping profile
endpoint.

The meal, its tags, preferred days, recipe rows, new catalog ingredients, and
profiles set through `ingredient_package` save in one transaction. Any failure
returns `422` and changes nothing.

| Field key | Message (English) | Cause |
| --- | --- | --- |
| `name`, `description` | `can't be blank` | Missing on create, or blank |
| `servings` | `must be a positive whole number` | Missing on create, zero, negative, fractional, or not a number |
| `meal_type_ids` | `can't be blank` | Missing on create, `[]`, or omitted on update of a meal without tags |
| `meal_type_ids` | `contains an unknown meal type` | An ID that is not in `GET /meal_types` |
| `preferred_days` | `must be an array of weekday names` | `null`, not an array, or an unknown name |
| `ingredients` | `must be an array` | Not an array |
| `ingredients` | `must use either ingredient_id or name` | Both or neither, or a malformed ID or name |
| `ingredients` | `contains an unknown ingredient` | `ingredient_id` not in the catalog |
| `ingredients` | `contains an unknown unit` | Missing or unknown `unit` |
| `ingredients` | `use ingredient_package to set the buying size` | A row sends `package_quantity` or `package_unit` |
| `ingredients` | `requires a container, valid contents, and the ID for an existing ingredient` | Invalid `ingredient_package` |
| `ingredients` | `includes an ingredient with a saved package size. Change it in My Ingredients` | `ingredient_package` differs from a saved size |
| `ingredients` | A sentence naming the invalid row field, such as `Quantity must be positive…` | Invalid quantity or other row value |

## Ingredients

Ingredients form one shared catalog. Each has a name, a shopping category, an
optional shopping profile, and optional measurement references.

### Ingredient object

```json
{
  "id": 12,
  "name": "Egg",
  "shopping_category": "dairy_eggs",
  "meals": [{ "id": 3, "name": "Omelette" }]
}
```

`meals` lists the meals that use the ingredient, sorted by case-insensitive name
and then ID. An unused ingredient has `"meals": []`.

### Routes

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| `GET` | `/ingredients` | — | `200` with every ingredient, sorted by lowercase name and ID |
| `POST` | `/ingredients` | `name`, optional `shopping_category` | `201` with the ingredient |
| `PUT`, `PATCH` | `/ingredients/:id` | Optional `name`, `shopping_category` | `200` with the ingredient |
| `DELETE` | `/ingredients/:id` | — | `200` with `{"data":true}` |

Names are trimmed and must be unique ignoring case. `shopping_category` takes a
code from `GET /shopping_categories` and defaults to `uncategorized`, including
for ingredients created through a meal. Renaming keeps the ID, so every meal,
menu, and shopping list preview shows the new name.

Deleting an ingredient also deletes its shopping profile and measurement
references. An ingredient used by any meal cannot be deleted.

| Status | Body | Cause |
| --- | --- | --- |
| `404` | `{"errors":"Ingredient not found"}` | Unknown ID on update or delete |
| `422` | `{"errors":{"name":["can't be blank"]}}` | Blank name |
| `422` | `{"errors":{"name":["has already been taken"]}}` | Duplicate name |
| `422` | `{"errors":{"shopping_category":["is not a valid shopping category"]}}` | Unknown, blank, or `null` category |
| `422` | `{"errors":"Cannot delete an ingredient used by meals. Remove it from those meals first."}` | Deleting an ingredient that meals use |

### Ingredient shopping profile

The profile records how the ingredient is bought. It decides the unit of its
[shopping list](#shopping-lists) item.

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/ingredients/:ingredient_id/shopping_profile` | `200` with the profile, or `{"data":null}` |
| `PUT`, `PATCH` | `/ingredients/:ingredient_id/shopping_profile` | `200` with the saved profile |
| `DELETE` | `/ingredients/:ingredient_id/shopping_profile` | `200` with `{"data":true}` |

```json
{
  "mode": "package",
  "shopping_unit": "jar",
  "package_quantity": "390",
  "package_unit": "g",
  "piece_weight": { "quantity": "272", "reference_quantity": "1" }
}
```

`PUT` and `PATCH` both replace the whole profile.

| `mode` | `shopping_unit` | `package_quantity`, `package_unit` |
| --- | --- | --- |
| `bulk` | `g`, `kg`, `ml`, or `l` | Absent or `null` |
| `piece` | `piece` | Absent or `null` |
| `package` | `jar`, `bag`, `can`, `bottle`, or `package` | Both absent or `null` when the size is unknown, or a positive quantity and `g`, `kg`, `ml`, `l`, or `piece` |

`piece_weight` is optional in every mode. It records that `quantity` grams
weigh `reference_quantity` pieces; `reference_quantity` defaults to `1`. Omit
the field to keep the current weight, or send `null` to remove it. The weight is
stored as the ingredient's `piece_weight` [measurement reference](#ingredient-measurement-references),
and the profile and weight save together.

Responses add `ingredient_id`, return `package_quantity` and `package_unit` as
`null` when unset, and include `piece_weight` only when one exists. Deleting the
profile keeps the measurement references and the recipes' quantities.

Invalid profiles return `422` with field errors under `mode`, `shopping_unit`,
`package_quantity`, `package_unit`, or `piece_weight`, and keep the previous
profile. An unknown ingredient returns `404` with `{"errors":"Ingredient not found"}`.

### Ingredient measurement references

References let the shopping list convert between grams, millilitres, and pieces
for one ingredient. The client does not edit them directly; it sets the piece
weight through the shopping profile.

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/ingredients/:ingredient_id/measurement_references` | `200` with the references sorted by `kind`, or `[]` |
| `PUT`, `PATCH` | `/ingredients/:ingredient_id/measurement_references` | `200` with the saved references |

```json
{
  "references": [
    {
      "kind": "density",
      "quantity": "13",
      "reference_quantity": "15",
      "source": "Product label",
      "description": "13 g per 15 ml of mayonnaise",
      "approximate": true
    }
  ]
}
```

| Field | Rules |
| --- | --- |
| `kind` | `density` (`quantity` grams per `reference_quantity` ml) or `piece_weight` (`quantity` grams per `reference_quantity` pieces). Each kind at most once. |
| `quantity` | Required [quantity](#values) |
| `reference_quantity` | Optional quantity, defaults to `1` |
| `source`, `description` | Required strings |
| `approximate` | Optional JSON boolean, defaults to `true` |

The request replaces every reference; `[]` removes them all. Ratios are kept as
entered, so `13` and `15` are not rounded to a single density. Invalid requests
return `422` with field errors, such as `measurement_references` for a
non-array or a repeated kind, and keep the previous set. An unknown ingredient
returns `404`.

## Menus

A menu covers one Monday–Sunday week. Each day has one slot per scheduled meal
type, and each slot holds one meal.

### Menu object

```json
{
  "id": 42,
  "people_count": 2,
  "from": "2026-12-07T00:00:00.000Z",
  "to": "2026-12-13T23:59:59.000Z",
  "created_at": "2026-12-01T09:30:00.000Z",
  "generation_notices": [
    "Pizza was scheduled on Monday to complete the menu; its preferred days are Friday, Saturday, Sunday."
  ],
  "days": [
    {
      "id": 17,
      "weekday": "monday",
      "meals": [
        {
          "id": 18,
          "name": "Tuna salad",
          "description": "Mix the ingredients and serve cold.",
          "servings": 2,
          "recipe_url": null,
          "meal_types": ["lunch", "dinner"],
          "preferred_days": [],
          "ingredients": [],
          "assignment_id": 123,
          "meal_type_id": 2,
          "meal_type": "lunch"
        }
      ]
    }
  ]
}
```

| Field | Description |
| --- | --- |
| `people_count` | Number of people the menu feeds. Shopping lists scale to it. |
| `from`, `to` | Monday 00:00:00 and Sunday 23:59:59 UTC |
| `generation_notices` | One sentence for each meal the generator scheduled outside its preferred days, in the request language. Notices describe the meal as it was at generation and do not change when the meal is edited. |
| `days[].meals` | The [meal object](#meal-object) plus the slot fields below, ordered by the meal type's schedule order |
| `assignment_id` | ID of the slot. It stays the same when the slot's meal changes. |
| `meal_type_id`, `meal_type` | The slot's meal type. Both are `null` for a meal without a confirmed slot; those meals follow the typed slots. |

### Routes

| Method | Path | Success |
| --- | --- | --- |
| `GET` | `/menus` | `200` with every full menu, newest week first |
| `GET` | `/menus/summaries` | `200` with `id`, `from`, and `to` for every menu, newest week first |
| `GET` | `/menus/:id` | `200` with one menu |
| `GET` | `/menus/home?date=YYYY-MM-DD` | `200` with the [home snapshot](#home-snapshot) |
| `POST` | `/menus/generate` | `201` with the [generated menu](#generate-a-menu) |
| `PUT`, `PATCH` | `/menus/:id` | `200` with the updated menu |

Menus sort by `from` descending and then by ID descending. A missing menu returns
`404` with `{"errors":"Menu with id 9 not found"}`.

`PUT` and `PATCH` accept only `people_count`. A request without it returns the
menu unchanged. An invalid value returns `422` with
`{"errors":{"people_count":["must be a positive whole number"]}}`.

### Home snapshot

`GET /menus/home` takes the client's local calendar date. A missing or
malformed date returns `422` with `{"errors":"Enter a date in YYYY-MM-DD format."}`.

```json
{
  "data": {
    "current_menu": { "id": 42, "people_count": 2, "days": [] },
    "next_week": { "from": "2026-12-14", "to": "2026-12-20" },
    "next_week_menu_id": null,
    "next_meal_date": null,
    "has_saved_menus": true,
    "has_meals": true
  }
}
```

| Field | Description |
| --- | --- |
| `current_menu` | The full menu whose week contains `date`, or `null`. When several do, the newest as ordered above. |
| `next_week` | The week the next generation will plan, as calendar dates |
| `next_week_menu_id` | ID of the newest menu starting in `next_week`, or `null` |
| `next_meal_date` | When `current_menu` has no meals on `date`: the next later date with scheduled meals in any menu. Otherwise `null`. |
| `has_saved_menus`, `has_meals` | Whether any menu or meal exists |

### Generate a menu

`POST /menus/generate` plans the week starting on the next Monday after the
current UTC date. The body is optional: `{"people_count":4}` sets the people
count. Without it, a week that already has a menu keeps that menu's count, and
a new week uses `1`.

The generator fills one slot per scheduled meal type on each day, using meals
tagged for that type. A meal appears at most once per day and can repeat on
other days. Among the complete schedules, it chooses one that first schedules
the fewest meals outside their preferred days and then repeats meals the fewest
times. Ties are broken at random.

A week has at most one menu. Generating replaces any menu that starts in the
same week, including its shopping checklist, and returns a menu with a new ID.
Generation is atomic: a failure leaves the previous menu in place.

| Status | Body |
| --- | --- |
| `422` | `{"errors":"Cannot complete the menu. Each meal time on a day needs a different eligible recipe."}` |
| `422` | `{"errors":"Cannot complete the menu. No meal times are configured."}` |
| `422` | `{"errors":{"people_count":["must be a positive whole number"]}}` |

`bin/rake menu:generate` runs the same generation without a request body, but
keeps a week that already has a menu instead of replacing it.

## Scheduled meal changes

These endpoints change which meal fills a slot of a saved menu. Each keeps the
slot's `assignment_id` and meal type, saves in one transaction, and returns
`200` with the full updated [menu](#menu-object).

Every request names the meal the client last saw in the slot. If the slot now
holds another meal, the request fails with `409 stale_assignment`; reload the
menu before retrying. Preferred days do not restrict these changes, and
generation notices stay as generated.

### Swap meals

`PATCH /menus/:menu_id/meal_assignments`

```json
{
  "assignments": [
    { "assignment_id": 123, "expected_meal_id": 18, "meal_id": 42 },
    { "assignment_id": 456, "expected_meal_id": 42, "meal_id": 18 }
  ]
}
```

Send two entries to exchange the meals of two slots on different days of the
same menu; each entry's `meal_id` must be the other slot's current meal. All
three IDs must be positive JSON integers. To put another meal into one slot,
[replace it with an unused meal](#replace-a-slot-with-an-unused-meal).

Each incoming meal must be tagged for its new slot's meal type, and its
destination day must not already contain it in another slot.

### List unused meals for a slot

`GET /menus/:menu_id/meal_assignments/:assignment_id/replacement_candidates`

Returns the meals tagged for the slot's meal type that appear nowhere in the
menu, sorted by ID. An empty result is `{"data":[]}`.

```json
{ "data": [{ "id": 7, "name": "Lentil soup" }, { "id": 31, "name": "Chicken tacos" }] }
```

### Replace a slot with an unused meal

`POST /menus/:menu_id/meal_assignments/:assignment_id/replace_with_unused_meal`

```json
{ "expected_meal_id": 18, "meal_id": 7 }
```

Both IDs must be positive JSON integers. The meal must be tagged for the slot's
meal type and must not appear anywhere in the menu.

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
| `422` | `invalid_payload` | `PATCH` | Not exactly two entries with three positive integer IDs |
| `422` | `duplicate_assignment` | `PATCH` | The same slot appears twice |
| `422` | `invalid_swap` | `PATCH` | Two entries that are not an exchange between different meals on different days |
| `422` | `invalid_assignment_id` | `GET`, `POST` | The path's assignment ID is not a positive integer |
| `422` | `invalid_replacement_payload` | `POST` | `expected_meal_id` or `meal_id` is not a positive integer |
| `422` | `meal_not_found` | `POST` | The incoming meal does not exist |
| `422` | `unassigned_slot` | All | The slot has no meal type |
| `422` | `incompatible_meal_type` | `PATCH`, `POST` | The meal is not tagged for the slot's meal type |
| `422` | `duplicate_daily_meal` | `PATCH`, `POST` | The meal is already on the destination day |

## Shopping lists

`GET /menus/:id/shopping_list` calculates the menu's groceries from its current
meals and ingredients. It saves nothing; to save a list that several devices
share, see the [shared shopping checklist](#shared-shopping-checklist).

```json
{
  "data": {
    "menu_id": 42,
    "from": "2026-12-07T00:00:00.000Z",
    "to": "2026-12-13T23:59:59.000Z",
    "people_count": 2,
    "categories": [{ "code": "produce", "position": 0 }],
    "items": [
      {
        "ingredient_id": 23,
        "name": "Tuna",
        "shopping_category": "pantry",
        "quantity": "2",
        "unit": "can",
        "status": "calculated",
        "required_quantity": "1.5",
        "required_unit": "can",
        "presentation": { "ingredient_id": 23, "mode": "package", "shopping_unit": "can", "package_quantity": "140.0", "package_unit": "g" }
      },
      {
        "ingredient_id": 9,
        "name": "Oil",
        "shopping_category": "pantry",
        "quantity": null,
        "unit": null,
        "status": "unquantified",
        "required_quantity": null,
        "required_unit": null
      }
    ],
    "meals_without_ingredients": [{ "id": 5, "name": "Leftovers" }],
    "conversion_warnings": []
  }
}
```

| Field | Description |
| --- | --- |
| `categories` | The full category catalog, as in `GET /shopping_categories` |
| `items` | One item per ingredient, sorted by category position, lowercase name, and ingredient ID |
| `items[].quantity`, `unit` | The amount to buy, or both `null` when the amount cannot be calculated |
| `items[].status` | `calculated`, `approximate` (a measurement reference marked approximate was used), or `unquantified` |
| `items[].required_quantity`, `required_unit` | The unrounded amount behind `quantity`, or `null` |
| `items[].approximate` | `true` when `status` is `approximate`; absent otherwise |
| `items[].presentation` | The ingredient's [shopping profile](#ingredient-shopping-profile), when it has one |
| `meals_without_ingredients` | Scheduled meals with no recipe rows, sorted by name and ID |
| `conversion_warnings` | Always `[]` |

A missing menu returns `404` with `{"errors":"Menu with id 9 not found"}`.

### How quantities are calculated

Every scheduled occurrence of a meal contributes each recipe row's quantity
multiplied by `people_count ÷ servings`. Totals for one ingredient are summed
across the whole menu before any rounding.

The ingredient's shopping profile decides the unit:

- **Package profile.** Rows measured in a container count as that many of the
  profile's container. Rows measured in grams, millilitres, or pieces are
  divided by the profile's contents; without known contents the item is
  unquantified. The total rounds to the nearest whole container, with halves
  rounding up. A total that rounds to zero is shown as the amount needed in the
  contents' unit (`g`, `ml`, or `piece`) when the contents are known, or as the
  fractional container count otherwise.
- **Bulk or piece profile.** The total is converted to `g` or `ml` for bulk and
  `piece` for piece.
- **No profile.** When every row uses a container, the item counts containers,
  labeled with the shared container unit or `package` if they differ. Otherwise
  the total is expressed in `g`, `ml`, or `piece`, the first of those the
  recipes use.

Units convert within their dimension through the [unit catalog](#get-units).
Between dimensions, only the ingredient's measurement references convert:
density for millilitres and grams, piece weight for pieces and grams. When any
part of the total cannot be converted, the item is unquantified: it lists the
ingredient by name with no amount.

Pieces round to three decimal places and then up to a whole number, so three
servings of a stored `0.666667` piece need 2 pieces. Grams and millilitres show three decimal
places, rounding halves up, and never less than `0.001`.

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
    "id": 6,
    "menu_id": 42,
    "from": "2026-12-07T00:00:00.000Z",
    "to": "2026-12-13T23:59:59.000Z",
    "people_count": 2,
    "categories": [{ "code": "produce", "position": 0 }],
    "items": [
      {
        "id": 91,
        "ingredient_id": 8,
        "name": "Eggs",
        "shopping_category": "dairy_eggs",
        "quantity": "6",
        "unit": "piece",
        "checked_at": null
      }
    ],
    "meals_without_ingredients": []
  }
}
```

The list keeps the live list's `from`, `to`, `people_count`, `categories`,
`meals_without_ingredients`, and item order. Each item stores `ingredient_id`,
`name`, `shopping_category`, `quantity`, `unit`, and `presentation` (only when
present) as they were at the start, plus its own `id` and `checked_at`. The
item keeps its values if the ingredient is later renamed or deleted.

Checking sets `checked_at` to the server's current UTC time; unchecking sets it
to `null`. Sending the current state changes nothing and keeps the timestamp.
Concurrent starts produce one list, and concurrent checks of different items
all persist.

Errors use the coded shape. `errors` is a string, except for
`invalid_shopping_check`, which puts its message under `errors.checked`.

```json
{ "code": "shopping_menu_not_found", "errors": "This menu is no longer available." }
```

| Status | `code` | Cause |
| --- | --- | --- |
| `404` | `shopping_menu_not_found` | The menu does not exist, including after regeneration, or the menu ID is not a positive integer |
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
{ "channel": "ShoppingListChannel", "menu_id": 42 }
```

`menu_id` must be a positive integer, as a number or string, for an existing
menu; otherwise the subscription is rejected. A menu accepts subscriptions
before shopping starts.

After a start, a change of checkmark, or a regeneration that deletes the list
commits, the channel sends:

```json
{ "type": "shopping_list_changed", "menu_id": 42 }
```

The event carries no list data. On receipt, read
`GET /menus/42/shared_shopping_list`; after a regeneration that read returns
`404 shopping_menu_not_found`. Requests that change nothing send no event.

## Days

`POST /days` adds a day to a menu and fills its slots.

```json
{ "menu_id": 1, "weekday_id": 1, "meal_ids": [1, 2] }
```

Each meal goes into a slot whose meal type it is tagged for, with one meal per
slot. Meals that do not fit any free slot are added without a meal type. The
response is `200` with the [day](#menu-object). A missing menu or weekday
returns `422` with field errors.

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
| `unassigned_slot` | `422` | Scheduled meal changes |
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
