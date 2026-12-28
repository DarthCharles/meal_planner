# Database model

[Project documentation](../../README.md)

The API stores its data in PostgreSQL. The `users` table stores Auth0 identities.
Households own recipes, menus, settings, their buying answers, and the
ingredients they add. The [listed ingredients](#ingredients) are shared by every
household.
`db/schema.rb` is the authoritative definition.

The [setup guide](../development/setup.md#set-up-postgresql) lists the local
databases and describes [production connections](../development/setup.md#databases).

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
- [Sessions](#sessions)
- [Deleting records](#deleting-records)

## Diagram

Every table with an `id` also has `created_at` and `updated_at`, except
`meal_ingredients` and `menu_slots`.

```mermaid
erDiagram
  HOUSEHOLDS ||--o{ MEMBERSHIPS : has
  USERS ||--o| MEMBERSHIPS : joins
  MEMBERSHIPS ||--o{ REALTIME_TICKETS : authorizes
  USERS ||--o{ SESSIONS : "signed in with"
  HOUSEHOLDS ||--o{ MEALS : owns
  HOUSEHOLDS |o--o{ INGREDIENTS : adds
  HOUSEHOLDS ||--o{ HOUSEHOLD_INGREDIENTS : answers
  INGREDIENTS ||--o{ HOUSEHOLD_INGREDIENTS : "bought as"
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
  INGREDIENTS ||--o{ SHOPPING_LIST_ITEMS : "listed in"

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
  SESSIONS {
    string id PK
    string user_id FK
    string digest UK
    datetime expires_at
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
    string cookbook_code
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
    string household_id FK "null when listed"
    string code UK "listed only"
    string name_es
    string name_en
    string normalized_name_es
    string normalized_name_en
    array synonyms_es
    array synonyms_en
    string shopping_category
    decimal grams_per_cup
    decimal grams_per_piece
    decimal kcal_per_100g
  }
  HOUSEHOLD_INGREDIENTS {
    string id PK
    string household_id FK
    string ingredient_id FK "unique with household_id"
    string buy_by
    string package_name
    decimal package_size
    string package_size_unit
    string brand
    decimal grams_per_cup
    decimal grams_per_piece
    boolean omit_from_shopping_list
  }
  MEAL_INGREDIENTS {
    string id PK
    string meal_id FK
    string ingredient_id FK
    bigint quantity_numerator
    bigint quantity_denominator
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
    decimal quantity
    string unit
    string package_name
    string brand
    boolean approximate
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
tables, such as a `package` recipe row needing the household's package answer
or a meal needing at least one meal type, are checked only by the
application.

## Conventions

Each `id` is a UUIDv7 string that the application assigns when it creates the
record. The API accepts only whole, lowercase UUIDs as record IDs. The
`normalized_name` columns use the PostgreSQL `C` collation.

Units, weekdays, meal types, and shopping categories are fixed catalogs in
Ruby (`Unit`, `Weekday`, `MealType`, and `ShoppingCategory`), not tables. Columns store their codes:

| Catalog | Stored as |
| --- | --- |
| Units | `g`, `kg`, `ml`, `l`, `teaspoon`, `tablespoon`, `cup`, `piece`, `package`. See [`GET /units`](api.md#get-units). |
| Weekdays | Integers 1 (Monday) to 7 (Sunday) |
| Meal types | `breakfast`, `lunch`, `dinner`, in that order |
| Shopping categories | `produce`, `meat`, `deli`, `dairy_eggs`, `bakery_tortillas`, `pantry`, `frozen`, `uncategorized`, in that order. See [`GET /shopping_categories`](api.md#get-shopping_categories). |

Weights, package sizes, and recipe quantities are greater than 0 and at most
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
| `joined_at` | First sign-in timestamp, or `NULL` while invited. The callback sets it when it creates the initial owner or signs in an invited member. |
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
| `cookbook_code` | The permanent code from `db/cookbook.yml` for a copied recipe. Recipes written by the household have `NULL`. A partial unique index on `household_id` and `cookbook_code` applies to active rows with a code. |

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
| `meal_id`, `ingredient_id` | Required. The ingredient is a listed one or an addition of the meal's household. |
| `quantity_numerator`, `quantity_denominator` | The exact quantity as a fraction, such as 1 and 3 for ⅓. Both positive `bigint` values. |
| `unit` | A unit code. `package` needs the household to buy the ingredient in a package. |
| `note` | Optional text such as `diced`; `NULL` when blank |
| `position` | Display order within the meal, starting at 0; unique per meal |

The same ingredient can appear in several rows of one meal.

## Ingredients

### `ingredients`

Every food that recipes can use. A row with no household is **listed**: it comes
from the food list in `db/foods.csv`, which
[`ingredients:load`](../development/backend.md#food-list) writes, and every
household uses it. A row with a household is that household's **addition**.

| Column | Rules |
| --- | --- |
| `household_id` | `NULL` for a listed ingredient, set for an addition |
| `code` | Unique, set for a listed ingredient and `NULL` for an addition. A code is never reused or removed. |
| `name_es`, `name_en` | Required and nonblank. An addition stores the typed name in both. |
| `normalized_name_es`, `normalized_name_en` | The names lowercased without accents. Each is unique among listed ingredients. `normalized_name_es` is unique among one household's additions. |
| `synonyms_es`, `synonyms_en` | Text arrays for search. Empty for an addition. |
| `shopping_category` | One of `produce`, `meat`, `deli`, `dairy_eggs`, `bakery_tortillas`, `pantry`, `frozen`, `uncategorized`. Defaults to `uncategorized`. |
| `grams_per_cup`, `grams_per_piece` | Optional weight of a cup and of a piece in grams. `NULL` for an addition. |
| `kcal_per_100g` | Optional calories, 0 or more. `NULL` for an addition. No response returns it. |

The application also refuses an addition whose name is a listed one.

### `household_ingredients`

How one household buys one ingredient. A household has no row until it saves an
answer; see [how it is saved](api.md#save-how-an-ingredient-is-bought).

| Column | Rules |
| --- | --- |
| `household_id`, `ingredient_id` | Required, unique together |
| `buy_by` | `piece`, `weight`, `package`, or `NULL` when not answered |
| `package_name`, `package_size`, `package_size_unit` | All set when `buy_by` is `package`, otherwise all `NULL`. The name is `jar`, `can`, `bag`, `bottle`, `box`, or `package`; the unit is `g`, `kg`, `ml`, `l`, or `piece`. |
| `brand` | Optional nonblank text of up to 120 characters |
| `grams_per_cup`, `grams_per_piece` | Optional corrections, used before the ingredient's own weights |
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
| `version` | Starts at 1 and increases with each checkmark change, each refresh that changes the list, and each rename, category change, or deletion of an ingredient on it |
| `source_digest` | A digest of the calculated lines and people count the list was saved from; the list reads stale when the menu's differ |
| `refreshed_at` | When a refresh last changed the list, or `NULL` |

### `shopping_list_items`

One purchase on a saved checklist. The amount columns copy the calculated
shopping line, so later changes to recipes or buying answers do not alter them.
Names and categories are not stored; they come from the ingredient. See
[the shopping list response](api.md#shopping-lists) for what each value means.

| Column | Rules |
| --- | --- |
| `ingredient_id` | Required source ingredient, unique within a list |
| `quantity`, `unit` | Required: the amount to buy, in a [unit code](#conventions) |
| `package_name`, `brand` | From the buying answer, or `NULL` |
| `approximate` | Whether a cup or piece weight took part. Defaults to false. |
| `meal_ids` | JSON array of the meals that use the ingredient. IDs must belong to the menu's household. |
| `in_menu` | False for a checked item whose line left the menu at a refresh; true otherwise |
| `checked_at`, `checked_quantity`, `checked_unit` | When the item was checked and the amount bought. `checked_at` is `NULL` while unchecked; a refresh that reopens an item keeps the amount bought. |

## Household settings

### `household_settings`

One row per household, created with the household.

| Column | Rules |
| --- | --- |
| `household_id` | Required household reference, unique |
| `default_people_count` | Integer from 1 to 100, default 2 for new rows. See the [settings API](api.md#settings) for where the count applies. |

## Users

`users` stores Auth0 identities with a UUIDv7 `id` and timestamps. The
required, non-blank `issuer` and `subject` columns form a unique index.
`email` is trimmed and lowercased. A partial unique index covers every
non-null email, including soft-deleted users' emails. `name` is nullable.
`email_verified` is required and defaults to false.
`deleted_at` is the soft-deletion timestamp, or `NULL` for an active user.

## Sessions

`sessions` keeps browsers signed in, one row per sign-in, with a UUIDv7 `id`
and timestamps. See [Authentication](api.md#authentication) for the cookie and
its renewal.

| Column | Rules |
| --- | --- |
| `user_id` | Required user reference, indexed |
| `digest` | Required, unique SHA-256 digest of the cookie's random 32-byte token. The token itself is never stored. |
| `expires_at` | Required expiration timestamp, indexed. Each sign-in deletes expired rows. |

## Deleting records

Removing a member permanently deletes their membership and user after
deleting their Auth0 login. When the last active member leaves, the API
removes invited members, blocks the remaining Auth0 login, and sets the
same `deleted_at` on the household, remaining membership, and user. It also
deletes that user's sessions, so a restored household starts signed out. Those
records stay outside the account gate and household menu generation.

If the last eligible successor leaves while Auth0 is deleting the owner's
login, the same three records are soft-deleted. Any invited members stay in
the inaccessible household until purge. Restoring a household requires the
owner's Auth0 login, even when account deletion proceeded with a missing login.

During the 30-day grace period the household's data stays in place. After
the grace period, purge permanently deletes the Auth0 logins, household,
memberships, users, menus, meals, additions, buying answers, settings, and the
menus' shopping lists. Listed ingredients stay. See [Restore and purge households](../development/backend.md#restore-and-purge-households).

The database carries out these rules through its foreign keys.

| Deleting | Also deletes | Blocked when |
| --- | --- | --- |
| A membership | Its realtime tickets | — |
| A user | Its sessions | A membership refers to it |
| A menu | Its slots, shopping list, and list items | — |
| A meal | Its recipe rows, meal type tags, and preferred weekdays | Any menu slot uses it |
| An ingredient | Its buying answers and shopping list items | Any recipe row uses it |

The API deletes only additions, and archives meals instead of deleting them.
