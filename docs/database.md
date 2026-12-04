# Database model

The application models shared menus, recipes, ingredients, measurement references,
and buying presentations. It has no authentication or ownership.

## Relationships

```mermaid
erDiagram
  MENUS ||--o| SHOPPING_LISTS : snapshots
  SHOPPING_LISTS ||--o{ SHOPPING_LIST_ITEMS : contains
  MENUS ||--o{ DAYS : "has many"
  WEEKDAYS ||--o{ DAYS : "belongs to"
  DAYS ||--o{ DAILY_MEALS : "has many"
  MEALS ||--o{ DAILY_MEALS : "has many"
  MEALS ||--o{ MEAL_PREFERRED_DAYS : prefers
  WEEKDAYS ||--o{ MEAL_PREFERRED_DAYS : identifies
  MEALS }o--o{ MEAL_TYPES : "many-to-many via meal_meal_types"
  MEAL_TYPES |o--o{ DAILY_MEALS : identifies_slot
  MEALS ||--o{ MEAL_INGREDIENTS : contains
  INGREDIENTS ||--o{ MEAL_INGREDIENTS : used_in
  UNITS ||--o{ MEAL_INGREDIENTS : measures
  INGREDIENTS ||--o| INGREDIENT_SHOPPING_PROFILES : configures
  INGREDIENTS ||--o{ INGREDIENT_MEASUREMENT_REFERENCES : describes
  UNITS ||--o{ INGREDIENT_SHOPPING_PROFILES : measures
  UNITS ||--o{ INGREDIENT_SHOPPING_PROFILES : package_contents

  INGREDIENT_SHOPPING_PROFILES {
    int id PK
    int ingredient_id FK "unique, not null"
    string mode "bulk, piece, package"
    int shopping_unit_id FK "not null"
    decimal package_quantity "optional for packages"
    int package_unit_id FK "optional for packages"
  }

  INGREDIENT_MEASUREMENT_REFERENCES {
    int id PK
    int ingredient_id FK "not null"
    string kind "density or piece_weight; unique per ingredient"
    decimal quantity "grams; positive"
    decimal reference_quantity "ml or pieces; positive; default 1"
    string source "not null"
    string description "not null"
    boolean approximate "default true, not null"
  }

  MENUS {
    int id PK
    datetime from "not null"
    datetime to "not null"
    json generation_notices "default [], not null"
    int people_count "default 1, positive, not null"
    datetime created_at
    datetime updated_at
  }

  SHOPPING_LISTS {
    int id PK
    int menu_id FK "unique, required"
    datetime from "required"
    datetime to "required"
    int people_count "positive, required"
    json meals_without_ingredients "array, default []"
    datetime created_at
    datetime updated_at
  }

  SHOPPING_LIST_ITEMS {
    int id PK
    int shopping_list_id FK "required"
    int ingredient_id "captured source ID, unique per list"
    string name "required"
    string shopping_category "required"
    string quantity "decimal string or null"
    string unit "null for name-only items"
    json presentation "object or null"
    datetime checked_at "null when unchecked"
    datetime created_at
    datetime updated_at
  }

  DAYS {
    int id PK
    int menu_id FK "not null, unique with weekday_id"
    int weekday_id FK "not null"
    datetime created_at
    datetime updated_at
  }

  WEEKDAYS {
    int id PK
    string name "not null, unique"
    datetime created_at
    datetime updated_at
  }

  DAILY_MEALS {
    int id PK
    int day_id FK "not null"
    int meal_id FK "not null"
    int meal_type_id FK "nullable scheduled type"
    datetime created_at
    datetime updated_at
  }

  MEALS {
    int id PK
    string name "not null"
    string description "not null"
    string recipe_url
    int servings "explicit, positive, not null"
    datetime created_at
    datetime updated_at
  }

  MEAL_PREFERRED_DAYS {
    int id PK
    int meal_id FK "not null, unique with weekday_id"
    int weekday_id FK "not null"
  }

  MEAL_TYPES {
    int id PK
    string description "not null, unique"
    int schedule_order "nullable"
    datetime created_at
    datetime updated_at
  }

  INGREDIENTS {
    int id PK
    string name "not null"
    string normalized_name "not null, unique"
    string shopping_category "default uncategorized, not null, constrained code"
    datetime created_at
    datetime updated_at
  }

  MEAL_INGREDIENTS {
    int id PK
    int meal_id FK "not null"
    int ingredient_id FK "not null"
    decimal quantity "not null"
    int unit_id FK "not null"
    string preparation_note
    int position "default 0"
    datetime created_at
    datetime updated_at
  }

  UNITS {
    int id PK
    string code "not null, unique"
    string name "not null"
    string dimension "mass, volume, count, package"
    decimal factor "factor to canonical unit; null for packages"
    datetime created_at
    datetime updated_at
  }
```

## Summary

- `Menu` has many `Day` records, one for each weekday.
- `Menu.people_count` is a positive integer defaulting to 1. `Meal.servings`
  explicitly records the positive number of people served by its stored quantities;
  new recipes have no implicit serving count. Changing counts does not rewrite quantities.
- Shopping lists use `quantity × people_count ÷ servings` for every scheduled
  occurrence, accumulate before rounding, and do not subtract pantry stock.
  They display calculable package counts, piece counts, or bulk quantities.
  Ingredients whose totals cannot be fully converted appear by name only.
  See the [shopping list API](api.md#shopping-lists) for display rules.
- Starting shopping creates a `ShoppingList` for the menu and captures the
  purchases in `ShoppingListItem` rows. The list also stores the date range,
  people count, and recipes missing ingredients. Checks update the item's
  `checked_at`. The captured ingredient ID survives deletion of its source.
- SQLite cascades menu deletion to its shopping list and the list's items.
  Regeneration performs those deletes in the menu replacement transaction.
- Production Action Cable stores transient notifications in a separate SQLite
  database. The app database holds the saved checklist and its checkmarks.
- `Day` belongs to a `Menu` and a `Weekday`.
- `Day` has many `Meal` records through `DailyMeal`.
- `DailyMeal.meal_type_id` identifies the saved slot type. A `null` type marks
  an assignment without a confirmed slot. The migration maps historical
  positions to breakfast, lunch, and dinner IDs. It leaves repeated
  position-`0` assignments untyped. On a day with no saved lunch or dinner
  position, a single position-`0` assignment is treated as breakfast only
  if the recipe still has a breakfast tag. The removal of the original
  positions is irreversible.
- `MealType.schedule_order` controls meal order for both generated and saved
  days, with meal-type ID breaking ties. A `null` schedule order keeps a type
  available as a recipe tag and places any existing meals with that type
  after the configured slots.
- `Meal` has many `MealType` records through `MealMealType`.
- A meal can belong to more than one type, such as breakfast and dinner.
- `MealPreferredDay` joins meals to preferred `Weekday` records. No rows means
  Any day. These preferences guide automatic generation and apply across the
  meal's types. They do not prevent assignments on other days.
- `Menu.generation_notices` stores generation snapshots in the existing JSON
  array. New entries are objects with `meal_name`, `weekday`, and
  `preferred_days`; the API renders these as localized strings. Historical
  string entries remain supported, including translation of the original
  English notice template. Reading another language does not modify storage.
- Seeded meal types are `breakfast`, `lunch`, and `dinner`.
- `Meal` has many `Ingredient` records through `MealIngredient`.
- `MealIngredient` stores the quantity, unit, preparation note, and display order.
- Units are selected from the structured `Unit` catalog instead of free text.
- Repeated ingredient rows are permitted in one recipe; quantities accumulate by
  ingredient ID while row notes and order remain independent.
- `Unit` stores a fixed standard's dimension and factor to g, ml, or pieces.
  Culinary volumes use 5 ml teaspoons, 15 ml tablespoons, and 240 ml cups.
  Package units have no universal factor. Model validation protects the standard.
- `IngredientMeasurementReference` stores a measured ratio, with at most one
  density and one piece weight per ingredient. `quantity` is grams;
  `reference_quantity` is ml for density or whole pieces for piece weight.
  Ratios use exact rational division during calculation, not a rounded density.
  Sources, descriptions, and approximation flags document each reference.
  The buying-profile API can update the piece-weight reference atomically with
  the profile. New weights get internal provenance; unchanged ratios retain
  existing metadata. No duplicate weight column is added to shopping profiles.
- `IngredientShoppingProfile` independently selects bulk, piece, or package
  buying. A package may store a content quantity and mass/volume/count unit;
  both fields may be null. When supplied they must form a valid pair.
  It is not a cooking conversion. Deleting a profile retains the ingredient's
  measurement references; deleting an unused ingredient removes both.
- Recipe packages store a count and their selected container unit. The buying
  container and its size come from `IngredientShoppingProfile`. The migration preserves
  conflicting historical sizes as exact direct measurements before removing
  the old contents columns.
  Updating a shopping presentation changes the contents used to calculate package
  rows. These rows also allow unknown contents. Direct recipe measurements keep
  their original quantities.
- Missing dimension bridges produce one name-only checklist item. Original
  quantities remain stored in recipe rows; no conversion is invented and no
  reference configuration is required. Existing reference records are retained,
  but the client has no measurement-reference form. Preparation notes do not
  automatically apply cooking or peeling yields.
- The measurement rebuild removes legacy equivalences, base units, and `round_up`.
  It clears disposable recipe ingredient rows and installs the standard catalog.
  Seeds recreate sample recipe rows and documented example references.

## Constraints

The schema enforces required foreign keys and prevents duplicate relationships:

- One weekday can appear only once within a menu.
- A meal cannot be added twice to the same day.
- Each preferred weekday can occur only once per meal, with foreign keys to both records.
- An ingredient name is unique after trimming and lowercasing.
- Ingredients may repeat within a meal; the meal/ingredient index is nonunique.
- Meal ingredient units must reference the unit catalog.
- Weekday names and meal type descriptions are unique.
- Recipe servings and menu people counts must be non-null positive integers,
  enforced by model validations and SQLite check constraints.
- Each ingredient has at most one shopping profile and one reference per kind.
- Each menu has at most one saved shopping list, with one item per captured
  ingredient ID. The quantity and unit must both be present or both be null.
- Measurement quantities and recipe quantities are positive, at most 1000000000,
  stored to six decimal places, and must remain positive after storage rounding.
- Profile modes, reference kinds, unit dimensions, positive factors, and package
  content field consistency have database constraints. Cross-table compatibility
  of unit dimensions is validated by models.

## Shopping categories

`ingredients.shopping_category` is a non-null string with default `uncategorized`.
Both a database check constraint and model validation restrict it to the ordered
codes in `ShoppingCategory`: `produce`, `meat`, `deli`, `dairy_eggs`,
`bakery_tortillas`, `pantry`, `frozen`, `uncategorized`. Categories describe grocery
departments and belong to shared ingredients, independently of recipes and optional
shopping profiles. No category table or translated labels are stored.

The category migration assigns the reviewed existing catalog by normalized name,
including canned tuna/corn and packaged sauces to pantry, broccoli and Pulled pork
BBQ Kowi to frozen, and spinach to produce. Unrecognized names remain uncategorized.
This is a one-time backfill; future ingredients default to uncategorized and are
classified explicitly through ingredient editing. Renaming preserves their category.
English and Spanish display labels live in the client translation catalogs.
