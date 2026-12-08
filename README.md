# Meal Planner

Meal Planner turns a personal recipe library into weekly menus and shopping lists.
A Rails 8.1 API stores recipes, ingredients, menus, and saved checklists in SQLite.
Comal, a mobile-first React, TypeScript, and Vite PWA in [`client/`](client/),
adapts to desktop screens. There is no authentication yet, so data is shared by
everyone using the same API.

After installing the Rails and client dependencies, start both servers from the
repository root with `bin/dev` and open `http://127.0.0.1:5173/`. The
[development guide](docs/development.md) covers requirements, setup, and tests.

## General documentation

- [Development guide](docs/development.md) covers requirements, setup, running both servers, Git hooks, tests, sample data, scheduled generation, and deployment.
- [API reference](docs/api.md) covers every endpoint's request, response, and errors, and how shopping quantities are calculated.
- [Postman](docs/postman.md) covers the request collection and its run order.
- [Database model](docs/database.md) covers the ER diagram, each table's columns and rules, and what deleting a record removes.
- [Client guide](docs/client.md) covers client commands, routes, navigation, source layout, data handling, languages, the PWA, and browser tests.
- [Repository guide](AGENTS.md) covers conventions, agent roles, and verification rules.

The [product brief](PRODUCT.md) describes who Comal is for and what it should do,
and the [design system](DESIGN.md) records the client's visual decisions.

## Feature guides

- [Weekly menus](docs/features/menus.md) covers generation, Home, Saved Menus, swaps, and replacement.
- [Recipes and ingredients](docs/features/recipes-and-ingredients.md) covers recipes, the ingredient catalog, and buying preferences.
- [Shopping lists](docs/features/shopping-lists.md) covers the live list, starting shopping, checking items, and syncing devices.

## Plans

- [Edit scheduled meals in a saved menu](docs/plans/menu-meal-assignment.md): done; mobile edge-scrolling check pending.
- [Shared shopping list](docs/plans/shared-shopping-list.md): first release implemented; deployment check pending.
