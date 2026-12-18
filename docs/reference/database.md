# Database model

[Project documentation](../../README.md)

The API stores its data in SQLite. The `users` table stores Auth0 identities.
Households own recipes, ingredients, menus, and settings.
`db/schema.rb` is the authoritative definition.

| Environment | Database file |
| --- | --- |
| Development | `db/development.sqlite3`, plus `db/development_cable.sqlite3` for Action Cable messages |
| Test | `db/test.sqlite3` |
| Production | `production.sqlite3`, plus `production_cable.sqlite3` for Action Cable messages, in `SQLITE_DATABASE_DIRECTORY` (default `db/`) |

- [Diagram](#diagram)
- [Conventions](#conventions)
- [Households and memberships](#households-and-memberships)
- [Realtime tickets](#realtime-tickets)
- [Recipes](#recipes)
- [Ingredients](#ingredients)
- [Menus](#menus)
- [Shopping lists](#shopping-lists)
- [Household settings](#household-settings)
- [Users](#users)
- [Deleting records](#deleting-records)

## Diagram

Every table with an `id` also has `created_at` and `updated_at`, except
`meal_ingredients` and `menu_slots`.

```mermaid
erDiagram
  HOUSEHOLDS ||--o{ MEMBERSHIPS : has
  USERS ||--o| MEMBERSHIPS : joins
  MEMBERSHIPS ||--o{ REALTIME_TICKETS : authorizes
  HOUSEHOLDS ||--o{ MEALS : owns
  HOUSEHOLDS ||--o{ INGREDIENTS : owns
  HOUSEHOLDS ||--o{ MENUS : owns
  HOUSEHOLDS ||--|| HOUSEHOLD_SETTINGS : configures
  MEALS ||--o{ MEAL_MEAL_TYPES : "tagged with"
  MEALS ||--o{ MEAL_PREFERRED_WEEKDAYS : prefers
  MEALS ||--o{ MEAL_INGREDIENTS : contains
  INGREDIENTS ||--o{ MEAL_INGREDIENTS : "used in"
  MENUS ||--o{ MENU_SLOTS : contains
  MEALS ||--o{ MENU_SLOTS : fills
  MENUS ||--o| SHOPPING_LISTS : "shopped with"
  SHOPPING_LISTS ||--o{ SHOPPING_LIST_ITEMS : contains
  INGREDIENTS |o--o{ SHOPPING_LIST_ITEMS : "bought as"

  HOUSEHOLDS {
    string id PK
    string name
    datetime deleted_at
  }
  USERS {
    string id PK
    string issuer
    string subject
    string email UK "where non-null"
    boolean email_verified
    string name
    datetime deleted_at
  }
  MEMBERSHIPS {
    string id PK
    string user_id FK,UK
    string household_id FK
    string role
    datetime joined_at "nullable while invited"
    datetime deleted_at
  }
  REALTIME_TICKETS {
    string id PK
    string membership_id FK
    string digest UK
    datetime expires_at
  }
  MEALS {
    string id PK
    string household_id FK
    string name
    string normalized_name
    text instructions
    string recipe_url
    int servings
    datetime archived_at
  }
  MEAL_MEAL_TYPES {
    string meal_id PK,FK
    string meal_type PK
  }
  MEAL_PREFERRED_WEEKDAYS {
    string meal_id PK,FK
    int weekday PK
  }
  INGREDIENTS {
    string id PK
    string household_id FK
    string name
    string normalized_name "unique with household_id"
    string shopping_category
    string buy_by
    string package_name
    decimal package_size
    string package_size_unit
    decimal grams_per_piece
    decimal grams_per_ml
    boolean omit_from_shopping_list
  }
  MEAL_INGREDIENTS {
    string id PK
    string meal_id FK
    string ingredient_id FK
    int quantity_numerator
    int quantity_denominator
    string unit
    string note
    int position
  }
  MENUS {
    string id PK
    string household_id FK
    date week_start "unique with household_id"
    int people_count
  }
  MENU_SLOTS {
    string id PK
    string menu_id FK
    int weekday
    string meal_type
    string meal_id FK
  }
  SHOPPING_LISTS {
    string id PK
    string menu_id FK,UK
    int people_count
    json meals_without_ingredients
    int version
    string source_digest
    datetime refreshed_at
  }
  SHOPPING_LIST_ITEMS {
    string id PK
    string shopping_list_id FK
    string ingredient_id FK
    string name
    string shopping_category
    decimal quantity
    string unit
    string package_name
    decimal needed_quantity
    string needed_unit
    json leftovers
    string status
    string missing_equivalence
    json meal_ids
    boolean in_menu
    datetime checked_at
    decimal checked_quantity
    string checked_unit
  }
  HOUSEHOLD_SETTINGS {
    string id PK
    string household_id FK,UK
    int default_people_count
  }
```

Check constraints in the database repeat the column rules listed below, so
rows written without validations still hold valid values. Rules that span
tables, such as a `package` recipe row needing its ingredient's package size
or a meal needing at least one meal type, are checked only by the
application.

## Conventions

Each `id` is a UUIDv7 string that the application assigns when it creates the
record. The API accepts only whole, lowercase UUIDs as record IDs.

Units, weekdays, meal types, and shopping categories are fixed catalogs in
Ruby (`Unit`, `Weekday`, `MealType`, and `ShoppingCategory`), not tables. Columns store their codes:

| Catalog | Stored as |
| --- | --- |
| Units | `g`, `kg`, `ml`, `l`, `teaspoon`, `tablespoon`, `cup`, `piece`, `package`. See [`GET /units`](api.md#get-units). |
| Weekdays | Integers 1 (Monday) to 7 (Sunday) |
| Meal types | `breakfast`, `lunch`, `dinner`, in that order |
| Shopping categories | `produce`, `meat`, `deli`, `dairy_eggs`, `bakery_tortillas`, `pantry`, `frozen`, `uncategorized`, in that order. See [`GET /shopping_categories`](api.md#get-shopping_categories). |

Ingredient buying amounts and recipe quantities are greater than 0 and at most
1,000,000.

## Households and memberships

`households.name` is required and nonblank. `households.deleted_at` is the
soft-deletion timestamp, or `NULL` for an active household. Each household
has one settings row. A menu's slots and shopping checklist inherit its household.

| Membership column | Rules |
| --- | --- |
| `household_id` | Required household reference |
| `user_id` | Required user reference, unique |
| `role` | `owner` or `member`. A partial unique index allows at most one owner per household. |
| `joined_at` | First authenticated request timestamp, or `NULL` while invited. Set it when creating the initial owner by hand. |
| `deleted_at` | Soft-deletion timestamp, or `NULL` for an active membership |

## Realtime tickets

`realtime_tickets` is in the primary database and uses the usual UUIDv7
ID and timestamps. See the [ticket API](api.md#realtime) for issuance and
connection rules.

| Column | Rules |
| --- | --- |
| `membership_id` | Required membership reference, indexed |
| `digest` | Required, unique SHA-256 digest of the ticket |
| `expires_at` | Required expiration timestamp, indexed for cleanup on issuance |

## Recipes

### `meals`

A recipe.

| Column | Rules |
| --- | --- |
| `household_id` | Required household reference |
| `name` | Required, 1 to 120 characters, with surrounding and repeated spaces removed |
| `normalized_name` | `name` lowercased without accents. Unique among active meals in the household. |
| `instructions` | Optional text; `NULL` when blank |
| `recipe_url` | Optional `http` or `https` URL of at most 2048 characters; `NULL` when blank |
| `servings` | Integer from 1 to 100: the number of people the recipe's quantities serve |
| `archived_at` | When the meal was archived, or `NULL`. Archived meals keep their place in saved menus but are left out of the meal list and of generation. |

### `meal_meal_types`

Tags a meal with a meal type. The primary key is the pair (`meal_id`,
`meal_type`).

### `meal_preferred_weekdays`

A weekday the generator prefers for a meal. The primary key is the pair
(`meal_id`, `weekday`). A meal with no rows suits every day.

### `meal_ingredients`

One row of a recipe.

| Column | Rules |
| --- | --- |
| `meal_id`, `ingredient_id` | Required references within the same household |
| `quantity_numerator`, `quantity_denominator` | The exact quantity as a fraction, such as 1 and 3 for ⅓. Both positive integers. |
| `unit` | A unit code. `package` needs an ingredient with a package size. |
| `note` | Optional text such as `diced`; `NULL` when blank |
| `position` | Display order within the meal, starting at 0; unique per meal |

The same ingredient can appear in several rows of one meal.

## Ingredients

### `ingredients`

The household's ingredient catalog, with how each ingredient is bought.

| Column | Rules |
| --- | --- |
| `household_id` | Required household reference |
| `name` | Required, with surrounding and repeated spaces removed |
| `normalized_name` | `name` lowercased without accents, unique within the household |
| `shopping_category` | One of `produce`, `meat`, `deli`, `dairy_eggs`, `bakery_tortillas`, `pantry`, `frozen`, `uncategorized`. Defaults to `uncategorized`. |
| `buy_by` | `piece`, `weight`, `volume`, or `package`: the unit the shopping list counts in |
| `package_name` | `jar`, `can`, `bag`, `bottle`, `box`, or `package`. Required when `buy_by` is `package`. |
| `package_size`, `package_size_unit` | Contents of one package, in `g`, `ml`, or `piece`. Both `NULL` or both set. |
| `grams_per_piece`, `grams_per_ml` | Optional equivalences that let the shopping list convert between mass, pieces, and volume |
| `omit_from_shopping_list` | When true, the ingredient stays in recipes but not on shopping lists. Defaults to false. |

## Menus

### `menus`

One week of meals.

| Column | Rules |
| --- | --- |
| `household_id` | Required household reference |
| `week_start` | The week's Monday, unique within the household |
| `people_count` | Integer from 1 to 100 |

### `menu_slots`

One meal scheduled in a menu. The API returns it as a slot of a menu day.

| Column | Rules |
| --- | --- |
| `menu_id`, `meal_id` | Required references within the same household |
| `weekday`, `meal_type` | The slot's day and time. Each pair is unique within a menu. |

A meal appears at most once per day of a menu.

## Shopping lists

### `shopping_lists`

The saved checklist for a menu, created when shopping starts. At most one per
menu.

| Column | Rules |
| --- | --- |
| `menu_id` | Required and unique |
| `people_count` | The menu's value when shopping started or the list was last refreshed |
| `meals_without_ingredients` | JSON array of the IDs of scheduled meals that had no recipe rows. IDs must belong to the menu's household. |
| `version` | Starts at 1 and increases with each checkmark change and each refresh that changes the list |
| `source_digest` | A digest of the calculated lines and people count the list was saved from; the list reads stale when the menu's differ |
| `refreshed_at` | When a refresh last changed the list, or `NULL` |

### `shopping_list_items`

One purchase on a saved checklist. The columns copy the calculated shopping
line, so later changes to recipes or ingredients do not alter them. See
[the shopping list response](api.md#shopping-lists) for what each
value means.

| Column | Rules |
| --- | --- |
| `ingredient_id` | The source ingredient, unique within a list. Set to `NULL` when the ingredient is deleted. |
| `name`, `shopping_category` | Required |
| `quantity`, `unit`, `package_name` | The amount to buy. `unit` is `g`, `kg`, `ml`, `l`, `piece`, or `package`. `quantity` and `unit` are both `NULL` or both set. |
| `needed_quantity`, `needed_unit` | The amount the recipes need, before rounding up |
| `leftovers` | JSON array of amounts that could not convert to `unit` |
| `status` | `calculated`, `approximate`, or `partial` |
| `missing_equivalence` | `grams_per_piece`, `grams_per_ml`, `package_size`, or `NULL` |
| `meal_ids` | JSON array of the meals that use the ingredient. IDs must belong to the menu's household. |
| `in_menu` | False for a checked item whose line left the menu at a refresh; true otherwise |
| `checked_at`, `checked_quantity`, `checked_unit` | When the item was checked and the amount bought. `checked_at` is `NULL` while unchecked; a refresh that reopens an item keeps the amount bought. |

## Household settings

### `household_settings`

One row per household, created with the household.

| Column | Rules |
| --- | --- |
| `household_id` | Required household reference, unique |
| `default_people_count` | Integer from 1 to 100, default 1. A newly generated menu takes this count. |

## Users

`users` stores Auth0 identities with a UUIDv7 `id` and timestamps. The
required, non-blank `issuer` and `subject` columns form a unique index.
`email` is trimmed and lowercased. A partial unique index covers every
non-null email, including soft-deleted users' emails. `name` is nullable.
`email_verified` is required and defaults to false.
`deleted_at` is the soft-deletion timestamp, or `NULL` for an active user.

## Deleting records

Removing a member permanently deletes their membership and user after
deleting their Auth0 login. When the last active member leaves, the API
removes invited members, blocks the remaining Auth0 login, and sets the
same `deleted_at` on the household, remaining membership, and user. Those
records stay outside the account gate and household menu generation.

If the last eligible successor leaves while Auth0 is deleting the owner's
login, the same three records are soft-deleted. Any invited members stay in
the inaccessible household until purge. A household in this state cannot
be restored because the owner's Auth0 login is gone.

During the 30-day grace period the household's data stays in place. After
the grace period, purge permanently deletes the Auth0 logins, household,
memberships, users, menus, meals, ingredients, settings, and the menus'
shopping lists. See [Restore and purge households](../development/backend.md#restore-and-purge-households).

The database carries out these rules through its foreign keys.

| Deleting | Also deletes | Blocked when |
| --- | --- | --- |
| A membership | Its realtime tickets | — |
| A menu | Its slots, shopping list, and list items | — |
| A meal | Its recipe rows, meal type tags, and preferred weekdays | Any menu slot uses it |
| An ingredient | — | Any recipe row uses it |

Deleting an ingredient keeps the shopping list items made from it, with
`ingredient_id` set to `NULL`. The API archives meals instead of deleting them.
