# 0001. Reference data lives in Ruby catalogs, not tables

[Decision records](README.md)

**Status: accepted.**

## Context

Units, weekdays, meal types, and shopping categories are fixed lists that
change only with the code. Tables for them only copied constants, needed
seeding, and the client already hard-coded the meal types.

## Decision

Each list is a frozen Ruby catalog (`Unit`, `Weekday`, `MealType`,
`ShoppingCategory`). Columns store the codes, with `CHECK` constraints, and
the API serves the catalogs from `GET /units`, `GET /meal_types`, and
`GET /shopping_categories`.

Not chosen: lookup tables with seed data.

## Consequences

- A new database starts empty and `db/seeds.rb` seeds nothing.
- Adding a value is a code change, a migration for the `CHECK` constraint,
  and a client type regeneration.
- See [Database model](../reference/database.md#conventions).
