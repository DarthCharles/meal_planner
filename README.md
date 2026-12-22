<p align="center">
  <img src="docs/assets/comal-icon.svg" alt="Comal" width="96" height="96">
</p>

# Meal Planner

Meal Planner turns a personal recipe library into weekly menus and shopping lists.
A Rails 8.1 API stores recipes, ingredients, menus, and saved checklists in PostgreSQL.
Comal, a mobile-first React, TypeScript, and Vite PWA in [`client/`](client/),
adapts to desktop screens. People sign in through
[Auth0](docs/development/setup.md#configure-auth0), and Rails keeps them signed
in with a session cookie. The browser reaches the client and the API on one
origin. Signed-in users access their household’s recipes and menus.

The [product brief](PRODUCT.md) describes who Comal is for and what it should do,
and the [design system](DESIGN.md) records the client's visual decisions.

## Quick start

After installing the Rails and client dependencies, start both servers from the
repository root and open `http://127.0.0.1:5173/`:

```bash
bin/dev
```

The [setup guide](docs/development/setup.md) covers requirements, installation,
and tests.

## Reading order

1. [Setup](docs/development/setup.md)
2. [Architecture](docs/concepts/architecture.md)
3. For the client, the [client guide](docs/development/client.md) and the
   [client agent instructions](client/AGENTS.md); for the API, the
   [backend guide](docs/development/backend.md) and the
   [backend agent instructions](docs/agents/backend.md). Then the
   [guides](#guides) for the part you will work on.

## Development

- [Setup](docs/development/setup.md) covers requirements, installation, running both servers, Git hooks, an overview of tests and CI, and deployment.
- [Backend guide](docs/development/backend.md) covers backend commands, database backups, scheduled generation, source layout and layers, patterns for requests, records, errors, transactions, generated client types, and new endpoints, and the test layout and API fixtures.
- [Client guide](docs/development/client.md) covers client commands, source layout, routes, patterns for navigation, data, languages, styling, and the PWA, and tests.
- [Postman](docs/development/postman.md) covers the request collection.

Agent instructions:

- [Repository guide](AGENTS.md) covers conventions, agent roles, and verification rules.
- [Client agent instructions](client/AGENTS.md) cover client ownership, coding practices, the design system, and testing.
- [Backend agent instructions](docs/agents/backend.md) cover backend ownership, how to extend the patterns, and verification.

## Concepts

- [Architecture](docs/concepts/architecture.md) covers the parts of the system, where their code lives, and how they connect.
- [Menu generation](docs/concepts/menu-generation.md) explains how the planner models a week as a min-cost flow, its cost tiers, and how to add a planning preference.

## Guides

- [Sign in to Comal](docs/guides/sign-in.md) covers signing in, opening links, and signing out.
- [Weekly menus](docs/guides/menus.md) covers generation, Home, Saved Menus, swaps, and replacement.
- [Recipes and ingredients](docs/guides/recipes-and-ingredients.md) covers recipes, ingredients, and how they are bought.
- [Shopping lists](docs/guides/shopping-lists.md) covers the live list, starting shopping, checking items, and syncing devices.

## Reference

- [API reference](docs/reference/api.md) covers every endpoint's request, response, and errors, and how shopping quantities are calculated.
- [Database model](docs/reference/database.md) covers the ER diagram, each table's columns and rules, and what deleting a record removes.

## Decisions

- [Decision records](docs/decisions/README.md) explain why the project is built the way it is.
