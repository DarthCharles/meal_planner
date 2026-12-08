# Database model

[Project documentation](../README.md)

The API stores its data in SQLite. There are no users or ownership columns:
every record is shared. `db/schema.rb` is the authoritative definition; this
page explains what each table means and how records depend on each other.

| Environment | Database file |
| --- | --- |
| Development | `db/development.sqlite3` |
| Test | `db/test.sqlite3` |
| Production | `production.sqlite3`, plus `production_cable.sqlite3` for Action Cable messages, in `SQLITE_DATABASE_DIRECTORY` (default `db/`) |

- [Diagram](#diagram)
- [Recipes](#recipes)
- [Ingredients and units](#ingredients-and-units)
- [Menus](#menus)
- [Shopping lists](#shopping-lists)
- [Deleting records](#deleting-records)
- [Reference data](#reference-data)

## Diagram

Every table also has `created_at` and `updated_at`, except `meal_preferred_days`.

```mermaid
erDiagram
  MEALS ||--o{ MEAL_MEAL_TYPES : "tagged with"
  MEAL_TYPES ||--o{ MEAL_MEAL_TYPES : tags
  MEALS ||--o{ MEAL_PREFERRED_DAYS : prefers
  WEEKDAYS ||--o{ MEAL_PREFERRED_DAYS : "preferred on"
  MEALS ||--o{ MEAL_INGREDIENTS : contains
  INGREDIENTS ||--o{ MEAL_INGREDIENTS : "used in"
  UNITS ||--o{ MEAL_INGREDIENTS : measures
  INGREDIENTS ||--o| INGREDIENT_SHOPPING_PROFILES : "bought as"
  UNITS ||--o{ INGREDIENT_SHOPPING_PROFILES : "shopping unit"
  UNITS |o--o{ INGREDIENT_SHOPPING_PROFILES : "contents unit"
  INGREDIENTS ||--o{ INGREDIENT_MEASUREMENT_REFERENCES : "converted by"
  MENUS ||--o{ DAYS : contains
  WEEKDAYS ||--o{ DAYS : names
  DAYS ||--o{ DAILY_MEALS : "has slots"
  MEALS ||--o{ DAILY_MEALS : fills
  MEAL_TYPES |o--o{ DAILY_MEALS : "slot type"
  MENUS ||--o| SHOPPING_LISTS : "shopped with"
  SHOPPING_LISTS ||--o{ SHOPPING_LIST_ITEMS : contains

  MEALS {
    int id PK
    string name
    string description
    string recipe_url
    int servings
  }
  MEAL_TYPES {
    int id PK
    string description UK
    int schedule_order
  }
  MEAL_MEAL_TYPES {
    int id PK
    int meal_id FK
    int meal_type_id FK
  }
  MEAL_PREFERRED_DAYS {
    int id PK
    int meal_id FK
    int weekday_id FK
  }
  WEEKDAYS {
    int id PK
    string name UK
  }
  INGREDIENTS {
    int id PK
    string name
    string normalized_name UK
    string shopping_category
  }
  UNITS {
    int id PK
    string code UK
    string name
    string dimension
    decimal factor
  }
  MEAL_INGREDIENTS {
    int id PK
    int meal_id FK
    int ingredient_id FK
    int unit_id FK
    decimal quantity
    string preparation_note
    int position
  }
  INGREDIENT_SHOPPING_PROFILES {
    int id PK
    int ingredient_id FK,UK
    string mode
    int shopping_unit_id FK
    decimal package_quantity
    int package_unit_id FK
  }
  INGREDIENT_MEASUREMENT_REFERENCES {
    int id PK
    int ingredient_id FK
    string kind
    decimal quantity
    decimal reference_quantity
    string source
    string description
    boolean approximate
  }
  MENUS {
    int id PK
    datetime from
    datetime to
    int people_count
    json generation_notices
  }
  DAYS {
    int id PK
    int menu_id FK
    int weekday_id FK
  }
  DAILY_MEALS {
    int id PK
    int day_id FK
    int meal_id FK
    int meal_type_id FK
  }
  SHOPPING_LISTS {
    int id PK
    int menu_id FK,UK
    datetime from
    datetime to
    int people_count
    json meals_without_ingredients
  }
  SHOPPING_LIST_ITEMS {
    int id PK
    int shopping_list_id FK
    int ingredient_id
    string name
    string shopping_category
    string quantity
    string unit
    json presentation
    datetime checked_at
  }
```

Decimal quantities use 18 digits with 6 decimal places and must be greater than
0 and at most 1000000000, enforced by check constraints.

## Recipes

### `meals`

A recipe.

| Column | Rules |
| --- | --- |
| `name`, `description` | Required |
| `recipe_url` | Optional; defaults to an empty string |
| `servings` | Required positive integer: the number of people the recipe's quantities serve |

### `meal_types`

The times of day a meal can fill, such as breakfast.

| Column | Rules |
| --- | --- |
| `description` | Required and unique. The API returns it as the meal type's name. |
| `schedule_order` | Optional. Types with a value get a slot on every generated day, in ascending order. Types without one can tag meals but get no slot. |

### `meal_meal_types`

Tags a meal with a meal type. Each pair is unique.

### `meal_preferred_days`

Records a weekday the generator prefers for a meal. Each pair is unique. A meal
with no rows can be scheduled on any day without a notice.

### `weekdays`

The seven days, by lowercase English `name`, which is unique.

## Ingredients and units

### `ingredients`

The shared ingredient catalog.

| Column | Rules |
| --- | --- |
| `name` | Required; trimmed before saving |
| `normalized_name` | Lowercase `name`; unique, so names are unique ignoring case |
| `shopping_category` | One of `produce`, `meat`, `deli`, `dairy_eggs`, `bakery_tortillas`, `pantry`, `frozen`, `uncategorized`. Defaults to `uncategorized`. |

### `units`

The fixed unit catalog. The model accepts only the codes and definitions listed
in [`GET /units`](api.md#get-units).

| Column | Rules |
| --- | --- |
| `code` | Unique unit code, such as `g` or `can` |
| `name` | English plural, such as `grams` |
| `dimension` | `mass`, `volume`, `count`, or `package` |
| `factor` | Amount of the canonical unit (`g`, `ml`, or `piece`) in one unit. `NULL` exactly when `dimension` is `package`. |

### `meal_ingredients`

One row of a recipe.

| Column | Rules |
| --- | --- |
| `meal_id`, `ingredient_id`, `unit_id` | Required references |
| `quantity` | Required decimal quantity, in `unit_id` |
| `preparation_note` | Optional text such as `diced` |
| `position` | Display order within the meal; defaults to 0 |

The same ingredient can appear in several rows of one meal.

### `ingredient_shopping_profiles`

How an ingredient is bought. At most one per ingredient.

| Column | Rules |
| --- | --- |
| `mode` | `bulk`, `piece`, or `package` |
| `shopping_unit_id` | Required. `g`, `kg`, `ml`, or `l` for bulk; `piece` for piece; a container unit for package. |
| `package_quantity`, `package_unit_id` | Contents of one container. Both `NULL`, or both set on a package profile with a unit of `g`, `kg`, `ml`, `l`, or `piece`. |

The database checks `mode` and the pairing of the contents columns; the model
checks which units each mode accepts.

### `ingredient_measurement_references`

Ratios that let shopping lists convert one ingredient between grams, millilitres,
and pieces. At most one of each `kind` per ingredient.

| Column | Rules |
| --- | --- |
| `kind` | `density`: `quantity` grams per `reference_quantity` millilitres. `piece_weight`: `quantity` grams per `reference_quantity` pieces. |
| `quantity`, `reference_quantity` | Required decimal quantities; `reference_quantity` defaults to 1 |
| `source`, `description` | Required text explaining where the ratio comes from |
| `approximate` | Required boolean, default `true`. Shopping list items that use an approximate reference are marked approximate. |

## Menus

### `menus`

One week of meals.

| Column | Rules |
| --- | --- |
| `from`, `to` | Required. Monday 00:00:00 and Sunday 23:59:59 UTC for generated menus. |
| `people_count` | Positive integer, default 1 |
| `generation_notices` | JSON array, default `[]`. Each entry is an object with `meal_name`, `weekday`, and `preferred_days`, captured at generation for a meal scheduled outside its preferred days. The API renders each entry as a sentence in the request language. An entry stored as a string is returned as stored, or translated when it matches the English notice sentence. |

Generation keeps one menu per week by replacing any menu that starts in the
same week.

### `days`

A weekday within a menu. Each menu has at most one day per weekday.

### `daily_meals`

A slot: one meal scheduled on a day. The API calls its ID `assignment_id`.

| Column | Rules |
| --- | --- |
| `day_id`, `meal_id` | Required. A meal appears at most once per day. |
| `meal_type_id` | The slot's meal type, or `NULL` for a meal without a confirmed slot |

The API orders a day's slots by the meal type's `schedule_order`, then
`meal_type_id`, then slot ID, with untyped slots last.

## Shopping lists

### `shopping_lists`

The saved checklist for a menu, created when shopping starts. At most one per
menu.

| Column | Rules |
| --- | --- |
| `menu_id` | Required and unique |
| `from`, `to`, `people_count` | The menu's values when shopping started |
| `meals_without_ingredients` | JSON array of `{id, name}` for scheduled meals that had no recipe rows |

### `shopping_list_items`

One purchase on a saved checklist. The columns copy the calculated shopping
list item, so later changes to recipes or ingredients do not alter them.

| Column | Rules |
| --- | --- |
| `ingredient_id` | The source ingredient's ID, unique within a list. It has no foreign key, so the item survives the ingredient's deletion. |
| `name`, `shopping_category` | Required |
| `quantity`, `unit` | Display quantity as a decimal string and its unit code. Both `NULL` or both set. |
| `presentation` | JSON object copied from the ingredient's shopping profile, or `NULL` |
| `checked_at` | When the item was checked, or `NULL` while unchecked |

## Deleting records

| Deleting | Also deletes | Blocked when |
| --- | --- | --- |
| A menu | Its days and slots; its shopping list and items (database cascade) | — |
| A meal | Its recipe rows, meal type tags, preferred days, and slots in every menu | — |
| An ingredient | Its shopping profile and measurement references | Any recipe row uses it |
| A unit | — | Any recipe row or shopping profile uses it |

Saved shopping list items keep their copied values when the meal or ingredient
they came from is deleted.

## Reference data

`bin/rails db:seed` creates the reference rows if they are missing:

- the seven weekdays;
- the meal types `breakfast`, `lunch`, and `dinner`, with schedule orders 10,
  20, and 30;
- every unit in the catalog.

The seeds also add sample meals, ingredients, and menus for development.
