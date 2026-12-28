# Architecture

[Project documentation](../../README.md)

This page names the parts of Meal Planner, where each one's code lives, and
how they work together. Read it after [Setup](../development/setup.md) and
before the guide for the area you will change.

## Overview

Meal Planner is two applications in one repository: a Rails API that stores
recipes, menus, and shopping lists in PostgreSQL, and Comal, a React PWA that
calls it over HTTP. Browsers use one origin, where a proxy serves the client
and passes `/api` and `/cable` to Rails. People sign in through Auth0, and
Rails keeps them signed in with a session cookie.

```mermaid
flowchart LR
  Client["Comal PWA<br/>client/"] -- "/api: JSON with a session cookie" --> API["Rails API<br/>app/"]
  Client -- "/cable: WebSocket with a ticket" --> Channel
  API -- "sign-in and accounts" --> Auth0["Auth0"]
  API --> DB[("PostgreSQL<br/>application data")]
  Channel --> CableDB[("PostgreSQL<br/>Solid Cable messages")]
  API -- "broadcast after commit" --> Channel["ShoppingListChannel"]
  Task["Host scheduler<br/>menu:generate and households:purge"] --> API
```

## Components

### Rails API

- **Does:** validates requests, applies the planning and shopping rules, and
  renders every response as `{ "data": … }`.
- **Code:** controllers in `app/controllers/` call one service or query each;
  services and queries in `app/services/`, whole-document input in
  `app/forms/`, records and value objects in `app/models/`, response shapes in
  `app/serializers/`, and `ApplicationError` in `app/errors/`.
- **Talks to:** the application database, Auth0 for sign-in and through its
  Management API for household accounts, and `ShoppingListChannel` for
  broadcasts.
- **More:** the [backend guide](../development/backend.md#layers) defines
  each layer's rules; the [API reference](../reference/api.md) defines every
  route.

### Sign-in and sessions

- **Does:** signs a browser in through Auth0, keeps the session in PostgreSQL,
  and gives the browser an `HttpOnly` cookie that scripts cannot read. Rails
  stores no Auth0 token.
- **Code:** `SessionsController`; `SignInService`, `AuthenticationService`,
  `UserSyncService`, and `SessionService` in `app/services/`; `Session` in
  `app/models/`; and the `SessionCookies` concern.
- **More:** [Authentication](../reference/api.md#authentication) and
  [Rails keeps the session](../decisions/0016-rails-keeps-the-session.md).

### Menu planner

- **Does:** fills each slot of a week with a recipe tagged for its meal time,
  never repeating a recipe within a day, and prefers preferred days, fewer
  repeats, and recipes not used in nearby weeks.
- **Code:** `MenuGenerationService` loads candidates and saves the menu;
  `WeeklySchedulePlanner` models the week as a min-cost flow network, which
  `MinCostFlow` solves. All three are in `app/services/`.
- **More:** [How menu generation works](menu-generation.md).

### Shopping lists

- **Does:** adds up a menu's ingredients into shopping lines, and keeps one
  shared, checkable copy per menu once shopping starts.
- **Code:** `ShoppingListCalculator` computes the lines for the live list;
  `ShoppingListService` stores the shared list, raises its `version` on each
  write, and broadcasts after the transaction commits. Both are in
  `app/services/`.
- **Talks to:** `ShoppingListChannel` in `app/channels/`, which streams one
  menu's events to subscribed clients.
- **More:** [Shopping lists](../guides/shopping-lists.md) and
  [Shared shopping checklist](../reference/api.md#shared-shopping-checklist).

### Food list

- **Does:** provides the ingredients every household shares, with their names,
  store sections, and weights of a cup and a piece.
- **Code:** `db/foods_source.csv` and the built `db/foods.csv`;
  `IngredientListBuild` and `IngredientLoad` in `lib/`.
- **More:** [Food list](../development/backend.md#food-list).

### Databases

- **Does:** PostgreSQL holds application data in one database and Action Cable
  messages, through Solid Cable, in another.
- **Code:** `db/schema.rb`; units, weekdays, meal types, and shopping
  categories are catalogs in Ruby, not tables.
- **More:** [Database model](../reference/database.md).

### Starter cookbook

- **Does:** offers a shared set of bilingual recipes that households can copy
  into their own libraries.
- **Code:** `Cookbook` reads `db/cookbook.yml`. `CookbookCopyService` saves
  each batch through the regular meal save service.
- **More:** [Cookbook](../development/backend.md#cookbook).

### Comal client

- **Does:** the phone-first PWA for planning menus, editing recipes and
  ingredients, and shopping.
- **Code:** `client/src/`. `api/` makes every HTTP request, one module per domain; screens live in
  `features/`, grouped by area; React Query caches server data.
- **Talks to:** the API at `/api` on its own origin, and `ShoppingListChannel`
  at `/cable` on the shopping list page.
- **More:** [Client guide](../development/client.md). The UI is built with the
  Greda design system, recorded in [DESIGN.md](../../DESIGN.md).

### Generated client types

- **Does:** keeps the client's response types identical to the serializers.
- **Code:** Typelizer writes `client/src/api/types/` from `app/serializers/`;
  CI fails when the committed types differ.
- **More:** [Generated client types](../development/backend.md#generated-client-types).

### Scheduled tasks

- **Does:** creates next week's menu for each active household and purges
  deleted households after their grace period. The host schedules both tasks.
- **Code:** `menu:generate` and `households:purge` in `lib/tasks/`.
- **More:** [Schedule menu generation](../development/backend.md#schedule-menu-generation)
  and [Restore and purge households](../development/backend.md#restore-and-purge-households).

## Data flow

Signing in runs as page navigations:

1. The browser opens `/api/auth/sign_in`, and Rails redirects it to Auth0.
2. Auth0 returns it to `/api/auth/callback`. Rails verifies the ID token,
   resolves the person's household account, and provisions a household on
   first sign-in when needed. It then creates a session, sets the cookie, and
   redirects to the page the person asked for.
3. Every later request carries the cookie, and use renews the session.

A typical write, such as swapping two meals:

1. A client screen calls a function in `client/src/api/`, which sends JSON
   to the API.
2. The controller checks the request's `Origin` and session, resolves the
   household, and passes the household and request parameters to the service.
3. The service locks the household, looks up the current records, checks
   the rules, and writes. A rejected operation raises an `ApplicationError`
   that renders with its `code`. See [Transactions and realtime](../development/backend.md#transactions-and-realtime).
4. A serializer renders the result as `{ "data": … }`, and React Query
   updates its cache.

`ShoppingListService` publishes `item_changed` and `list_changed`, and menu
generation and slot edits publish `menu_changed`, after commit. Rails accepts
[ticketed Cable connections](../reference/api.md#realtime) and checks account
access before each checklist delivery.

## Constraints

- **Authenticated access.** A session cookie authenticates each request, and
  signed-in users access recipes and menus within their household. See
  [API authentication](../reference/api.md#authentication).
- **One origin.** The client and the API share it in every environment, and a
  request that changes data must come from it. See
  [Origin](../reference/api.md#origin).
- **The client's date decides "today".** Requests that depend on today send
  the device's date; the server clock is used only where no client exists.
- **Reference data is code, except foods.** Catalogs live in Ruby and
  `db/seeds.rb` seeds nothing. Listed ingredients are rows that
  `ingredients:load` writes from `db/foods.csv`.
- **One contract, two sides.** The API reference, the recorded fixtures in
  `docs/fixtures/`, and the generated types describe the same responses, and
  tests fail when they drift.
