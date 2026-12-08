# Plan: Shared shopping list

[Project documentation](../../README.md)

**Status: first release implemented; deployment check pending.** BE1, FE1,
BE2, and FE2 are on `main`, from `df095e6` (saved checklist) through `fc3fc51`
(realtime sync). Integration 2, which includes confirming the deployed `/cable`
WebSocket upgrade over mobile data, has not been recorded. The optional refresh
follow-up (BE3, FE3) has not started. The [shopping list guide](../features/shopping-lists.md)
and the [API reference](../api.md#shared-shopping-checklist) describe the current
behavior. The rest of this plan records the design as it was proposed.

Shoppers can open the same weekly menu on multiple phones, split up in the
store, and see each other's checkmarks as they shop. There is no app-level
two-person limit. The current shopping list
is calculated live, and its checks are stored in each browser. The shared list
saves the items and checkmarks in SQLite. This release uses the app's existing
shared access model. Family accounts and menu permissions are future work.
[Current shopping list API](../api.md#shopping-lists) · [Current client behavior](../features/shopping-lists.md)

## Milestone tracker

Check off each implementation milestone when its completion criteria are met.
Track integration separately after Rails and React are connected.

### First release

- [x] **BE1** Save the checklist and expose the HTTP endpoints.
- [x] **FE1** Build the start and check flow, including retries.
- [x] **Integration 1** Verify the shared checklist against the running Rails API.
- [x] **BE2** Broadcast committed changes through Action Cable. The deployed
  WebSocket check is tracked with Integration 2.
- [x] **FE2** Sync checkmarks and recover after disconnects or missed events.
- [ ] **Integration 2** Pass the deployed three-client test, including mobile data.

### Optional follow-up

- [ ] **BE3** Add refresh preview and apply endpoints.
- [ ] **FE3** Build the refresh preview and confirmation flow.
- [ ] **Integration 3** Verify refresh and check preservation across devices.

## Shopping workflow

1. The existing shopping page shows a live preview until someone taps
   **Start shopping**. Rails saves the calculated list for that menu. Everyone
   opens the same saved list, including shoppers who start simultaneously.
2. A shopper checks or unchecks an item. Every other phone viewing that list
   receives the change and updates its checkmark and progress count. The saved
   list is shared by clients connected to the same Rails instance.
3. Menu and recipe edits take effect in the live calculation. The saved list
   displays the items, quantities, and people count from its most recent save.
4. **Regenerate menu** replaces the week's menu and deletes its saved shopping
   list with it. The existing regeneration confirmation explains that the list
   and checks will be cleared. Open shopping pages tell their shoppers that
   the menu was replaced. Starting from the new menu creates a fresh list.

The first release keeps the saved purchases fixed for the life of the list.
**Refresh from menu** is an optional follow-up. It previews changes before
applying them, preserves checks on unchanged purchases, and starts new or
changed purchases unchecked.

## Implementation milestones

Read [repository instructions](../../AGENTS.md), then the [Rails instructions](../agents/backend.md)
and [client instructions](../../client/AGENTS.md) for your area. Assign and review
each backend and frontend milestone independently. For each pair, agree on
example payloads and errors first so frontend work can start against mocks.
Connecting the frontend to Rails is a separate integration checkpoint.

Before implementing the realtime path, confirm that the intended host supports
persistent storage, HTTPS, and WebSocket upgrades. Test the deployed `/cable`
connection over mobile data after BE2 configures its adapter and routing. Use
the deployment's private access boundary while the API is unauthenticated.
[Local setup](../development.md) · [Deployment configuration](../../config/cable.yml)

### Backend milestones

| Milestone | Deliverable | Done when |
| --- | --- | --- |
| **BE1 · Save the checklist** | Add the list and item tables, read/start/check endpoints, and regeneration cleanup. Publish request, response, and error fixtures for FE1. | Rails tests prove simultaneous starts produce one list, simultaneous writes to different items persist, repeated checks preserve `checked_at`, and cross-menu writes fail. Menu edits leave the saved purchases intact, and regeneration clears the old list transactionally. |
| **BE2 · Broadcast committed changes** | After BE1, implement the menu-scoped Action Cable channel and broadcast committed starts, check changes, and removals. Configure the production adapter and `/cable` routing. Publish the event examples for FE2. | Channel tests cover stream scoping, commit and rollback, repeat requests, and the old menu stream during regeneration. The deployed endpoint accepts a WebSocket upgrade from the intended client origin. |
| **BE3 · Refresh the saved list (optional)** | After BE2, add preview and apply endpoints, snapshot reconciliation, stale-token handling, and a refresh event after commit. Publish preview and error fixtures for FE3. | Rails tests cover added, removed, and changed purchases, preserved checks on unchanged items, stale previews, checks during preview, and delayed writes to replaced items. |

### Frontend milestones

| Milestone | Deliverable | Done when |
| --- | --- | --- |
| **FE1 · Start and check** | Use the BE1 HTTP contract for **Start shopping**, the saved receipt, authoritative reads after writes, and per-item retry. Keep the live and saved query keys separate. Handle offline HTTP errors and definitive menu deletion. | Playwright covers preview, start, check and uncheck, reload, delayed write responses, failed writes, and menu deletion. |
| **FE2 · Sync and reconnect** | After FE1, use the BE2 event contract to subscribe and refetch on events, reconnect, and foregrounding. Reconcile periodically while the page is visible. | Playwright covers the subscription lifecycle, events arriving during reads, and recovery from a missed event. |
| **FE3 · Preview and apply refresh (optional)** | After FE2, use the BE3 HTTP contract to build **Refresh from menu** with its own preview and confirmation. Keep the menu people-count action distinct. | Playwright covers cancel, apply, stale conflict, and discarding pending writes to removed or replaced rows. |

### Integration checkpoints

1. **Saved checklist, BE1 + FE1.** Verify through the running Rails API that
   clients starting simultaneously get the same list and can reload to see
   persisted checks. Verify that independent checkbox writes both persist.
2. **First usable release, BE2 + FE2.** Use at least three clients on the same
   deployment, including a phone on mobile data. Start on one client and see
   the list open on the others. Disconnect one client, check different items
   from the others, and confirm the first catches up on reconnect. Simulate a
   dropped write response and verify retry. Suppress one broadcast and verify
   that a client which stays connected catches up. Regenerate the menu and
   confirm the old list clears from every open screen. Verify HTTP error
   handling in the installed PWA.
3. **Optional refresh follow-up, BE3 + FE3.** Preview and apply a changed menu
   during a shared trip. Verify that the update reaches every client and keeps
   the latest checks for unchanged purchases. Canceling or attempting to apply
   a stale preview leaves the current list intact.

## Rails data and API

- `shopping_lists` belongs to `menus` and has a unique index on `menu_id`.
  Store the menu date range, people count used for the snapshot, and missing-recipe
  notice data. Add `snapshot_version` in BE3 when refresh starts using it.
- `shopping_list_items` belongs to `shopping_lists` and has a unique index on
  `(shopping_list_id, ingredient_id)`. Store the source ingredient ID, name,
  category code, display quantity and unit (both nullable), buying presentation,
  and nullable `checked_at`. Store `ingredient_id` as a captured source ID so
  deleting the live ingredient leaves the snapshot readable. Deleting a menu
  removes its list and items in the same transaction.
- Build snapshots using `MenuShoppingListService`. On refresh, match items by
  source ingredient ID. Compare the normalized display quantity, unit, and
  buying presentation, including package contents. An unchanged purchase keeps
  its item ID and `checked_at`, even if its name or category changed. A changed
  purchase gets a fresh item ID and starts unchecked. Removing an ingredient
  removes its row, so adding it back starts unchecked.

### Rails implementation sequence

1. Add a migration and `ShoppingList` and `ShoppingListItem` models. Give both
   tables their own primary keys and timestamps. Require `menu_id`, the date
   range, and positive `people_count` on lists. Store missing-recipe notices as
   a JSON array with an empty-array default. Require `shopping_list_id`,
   `ingredient_id`, `name`, and `shopping_category` on items. Store `quantity`
   as the calculator's decimal string, `unit` as a string, and `presentation`
   as a nullable JSON object. Enforce that quantity and unit are both present
   or both null. Use foreign keys with cascade deletion for `menus` →
   `shopping_lists` → `shopping_list_items`. Keep the captured ingredient ID
   independent of the live ingredient table. Add a positive, non-null
   `snapshot_version` defaulting to `1` when implementing BE3.
2. Add `SharedShoppingListsController` and a snapshot service under
   `app/services/`. Keep request parsing and status mapping in the controller.
   Reuse `MenuShoppingListService` to capture the date range, people count,
   missing-recipe notices, and purchase fields. Use the same purchase field
   selection for start and refresh. Return categories from
   `ShoppingCategory.catalog` and sort saved items by category position, name,
   and ingredient ID as the live service does. Read list metadata and items in
   a single consistent read so a refresh cannot mix snapshot versions.
3. Open the write transaction before loading the menu, list, or item used to
   make a write decision. Follow the existing SQLite transaction pattern in
   `MenuMealAssignmentService`. Let the unique `menu_id` index protect
   concurrent starts. Inside the transaction, return the existing list if
   found. Otherwise calculate, insert the list and all its items, and commit.
   If a competing start wins the unique constraint, recover the winning list
   after rollback and return `200`. Retry transient SQLite write contention
   at the transaction boundary with fresh reads and a bounded retry policy.
   Return `503` if contention persists, so the client can offer a retry.
   [Existing write pattern](../../app/services/menu_meal_assignment_service.rb) · [SQLite transaction isolation](https://www.sqlite.org/isolation.html)
4. Apply checks through a lookup scoped as `menu → shopping_list → items`.
   Parse `checked` as a JSON boolean. When the requested state differs, set
   `checked_at` to the server's current time or `nil` and save only that row.
   Repeating the current state returns the existing item unchanged. Concurrent
   writes to different items all persist. The last committed write wins for
   the same item. Give replaced purchases new database IDs so delayed writes
   to an old item fail the scoped lookup.
5. Start signal delivery in BE2. Register the event with the write
   transaction's `after_commit` hook. For regeneration, capture old menu IDs
   that have shared lists before `MenuGenerationService` deletes them and
   publish to those streams after the outer regeneration transaction commits.
   Test rollback and repeat steps that leave the stored state unchanged. Keep
   broadcast failures visible in server logs while returning the actual
   outcome of the committed write to the client. [Rails transaction callbacks](https://api.rubyonrails.org/classes/ActiveRecord/Transaction.html#method-i-after_commit)

Keep `GET /menus/:id/shopping_list` as the live calculation. For the routes
below, `/menus/:menu_id/shared_shopping_list` is the base path.

| Milestone | Request | Contract |
| --- | --- | --- |
| BE1 | `GET` base path | Return `200` with `{ data: null }` for an existing menu before shopping starts, or `{ data: list }` once saved. A missing menu returns `404`. Set `Cache-Control: no-store`. |
| BE1 | `POST` base path | Start shopping. Return `201` with `{ data: list }` on creation and `200` with the existing list on repeat requests. |
| BE1 | `PATCH /items/:item_id` | Accept `{ checked: true }` or `{ checked: false }` and return `{ data: item }` with `200`. |
| BE3 | `GET /refresh_preview` | Return the proposed additions, removals, and changes, the proposed people count, and a `refresh_token`. |
| BE3 | `POST /refresh` | Accept `{ refresh_token }`. Apply the preview in one transaction and return `{ data: list }` with `200`. |

The list representation includes `id`, `menu_id`, `from`, `to`, `people_count`,
`categories`, `items`, and `meals_without_ingredients`. BE3 adds
`snapshot_version` to this response.
Each item includes `id`, `ingredient_id`, `name`, `shopping_category`,
`quantity`, `unit`, `presentation` when configured, and `checked_at` as a UTC
timestamp or `null`. Categories and presentations use the existing grocery
codes. Quantity is a decimal string or explicit `null`, just as in the live
API. Keep `from` and `to` in the same UTC ISO 8601 format as the live list.
The refresh preview's `data` includes `added`, `removed`, `changed`,
`people_count`, `meals_without_ingredients`, and `refresh_token`. `added`
contains proposed purchases, `removed` contains saved items, and `changed`
contains `{ before, after }` pairs for items with edited names, categories,
or purchase details. `before` is the saved item and `after` is the proposed
purchase. Proposed purchases contain `ingredient_id`, `name`,
`shopping_category`, `quantity`, `unit`, and `presentation` when configured.
Show changes to the people count or missing-recipe notices in the preview even
when the item list is identical.

Return stable codes with localized messages in the existing `errors` envelope.
Malformed JSON uses Rails' `400` response.

| Status | Code | Condition |
| --- | --- | --- |
| `404` | `shopping_menu_not_found` | The menu does not exist, including after regeneration. |
| `404` | `shopping_list_not_found` | An existing menu has no saved list for an item write or refresh. |
| `404` | `shopping_item_not_found` | The item is absent from the requested list, including an ID from another list or one replaced by refresh. |
| `422` | `invalid_shopping_check` | `checked` is missing or is not a JSON boolean. |
| `422` | `invalid_shopping_list_refresh_token` | The refresh token is missing, invalid, or issued for another list. Optional BE3. |
| `409` | `stale_shopping_list_preview` | The refresh token is valid and the snapshot version or proposed snapshot has since changed. Optional BE3. |
| `503` | `shopping_list_busy` | SQLite write contention persisted after bounded server retries. |

```json
{
  "code": "invalid_shopping_check",
  "errors": { "checked": ["Select checked or unchecked."] }
}
```

```json
{
  "code": "shopping_menu_not_found",
  "errors": "This menu is no longer available."
}
```

### JSON examples for the Rails and React handoff

The [FE1 HTTP fixtures](../fixtures/shared-shopping-list.json) cover start, replay,
check, uncheck, and the stable error responses.

`GET /menus/42/shared_shopping_list` before start returns `200` with
`{"data":null}`. The list response after start uses this shape.

```json
{
  "data": {
    "id": 6,
    "menu_id": 42,
    "from": "2026-12-07T00:00:00Z",
    "to": "2026-12-13T23:59:59Z",
    "people_count": 2,
    "categories": [
      { "code": "produce", "position": 0 },
      { "code": "meat", "position": 1 },
      { "code": "deli", "position": 2 },
      { "code": "dairy_eggs", "position": 3 },
      { "code": "bakery_tortillas", "position": 4 },
      { "code": "pantry", "position": 5 },
      { "code": "frozen", "position": 6 },
      { "code": "uncategorized", "position": 7 }
    ],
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

`PATCH /menus/42/shared_shopping_list/items/91` with `{"checked":true}`
returns `200` with the same item under `data`, now with `checked_at` set.
An uncheck returns that item with `checked_at: null`. The item path uses the
saved item ID (`91`), which stays distinct from the ingredient ID (`8`).

### Refresh algorithm for BE3

1. Load the saved list and calculate the candidate snapshot. Compare items by
   captured `ingredient_id`. Compare display quantity and unit and the buying
   presentation fields (`mode`, `shopping_unit`, `package_quantity`, and
   `package_unit`). Normalize decimal strings before comparing, and treat
   omitted and null package contents consistently. Compare names and categories
   separately to show display changes without clearing checks.
2. Sign a token with Rails' message verifier covering the menu ID, list ID,
   `snapshot_version`, and a digest of the proposed snapshot. Use a deterministic
   serialization with stable field and item ordering. Exclude `checked_at`,
   localized labels, and calculated metadata unused by the saved list.
3. On apply, validate the token inside the write transaction after loading
   fresh state and recalculating. Return `422` for an invalid token or one
   issued for a different list. Return `409` with
   `code: "stale_shopping_list_preview"` if the snapshot version or candidate
   changed. Apply the confirmed candidate to the latest checks. Keep IDs and
   timestamps for unchanged purchases, update display fields in place, delete
   removed and changed items, and insert new and changed purchases unchecked.
   Bump `snapshot_version` only when snapshot data changed. Emit one event
   after a changed refresh commits, regardless of how many rows changed.

## Realtime and reconnect behavior

- Add `ShoppingListChannel` under `app/channels/`. Subscribe with
  `{"channel":"ShoppingListChannel","menu_id":42}` and reject invalid or
  missing menu IDs. Start streaming for an existing menu even if its list has
  yet to be created. Use the same menu stream to send
  `{"type":"shopping_list_changed","menu_id":42}` after a committed start,
  check change, refresh, or removal. Use the captured menu ID for removal
  broadcasts because the record has already been deleted.
  See the [FE2 subscription and event examples](../api.md#checklist-events).
- Route Cable notifications, subscription confirmation, reconnect, and
  foreground transitions through the same read coordinator as successful HTTP
  writes. When a signal arrives during a read, queue one follow-up GET after
  it settles, including during initial loading. Coalesce multiple signals into
  that follow-up. Honor the query's abort signal when leaving or changing
  menus and drop any queued reads for the old menu. If the channel rejects a
  subscription after a disconnect, refetch over HTTP to check whether the menu
  still exists.
- Reconcile open checklists every 30 seconds while the page is visible, even
  with a connected socket. Skip a periodic tick if a read is already running.
  Provide a **Sync checks** action for an immediate read when needed. This
  handles a lost broadcast without relying on a disconnect or a second edit.
  Stop the interval when the page is hidden, the menu is gone, or the view
  unmounts. **Sync checks** reads the saved list. The optional **Refresh from
  menu** action applies changes to the saved purchases.
- Use the current async adapter in development and Solid Cable in production
  unless the deployment already provides Redis. Configure persistent storage,
  HTTPS, and the proxy's `/cable` WebSocket upgrade. Allow the deployed client
  origin for HTTP CORS and Action Cable separately. All phones must be able to
  reach the same Rails deployment from the store. [Current Cable config](../../config/cable.yml) · [Rails Action Cable guide](https://guides.rubyonrails.org/action_cable_overview.html#configuration) · [Solid Cable](https://github.com/rails/solid_cable)

## React implementation sequence

1. Add `SharedShoppingList`, `SharedShoppingListItem`, and the request/response
   contracts to `client/src/types.ts`. Share purchase fields with the live
   types where they match, and retain live calculation metadata on the live
   response. Put HTTP calls in `client/src/api.ts`. Add a separate key such as
   `queryKeys.sharedShoppingList(menuId)` and wire the hooks in
   `client/src/features/menu/queries.ts`. State is `undefined` before the first
   read, `null` when no list exists, or a saved list. Reserve `null` for the
   explicit `{ "data": null }` API response. Guard against malformed success
   responses at the shared-list request boundary. Limit the service worker's
   app-shell fallback to navigation requests so an offline API GET surfaces an
   error. Menu and recipe mutation hooks keep invalidating the live calculation.
   Use a single read coordinator per open saved-list query to avoid overlapping
   GETs for the same menu and coalesce queued follow-up reads.
2. Make `ShoppingListContent.tsx` render loading and error states while the
   shared read resolves, show the existing preview and **Start shopping** for
   `null`, and render the saved list when present. Enable live preview fetching
   only when it is needed for the preview. Keep the people-count editor there
   for the first release. Use `ShoppingReceipt.tsx` for both views and pass it
   check state and callbacks from the shared-list flow. When showing saved
   items, use the item's ID as its React key and use `checked_at` to derive
   confirmed checkmarks. The preview displays purchases with check controls
   available once shopping starts. Remove the browser-only checkmark store
   from the shared path. Ingredient drilldown still opens the current menu's
   recipes, so label it accordingly and handle a deleted live ingredient.
   If `shopping_menu_not_found` confirms regeneration, remove the stale receipt,
   clear pending checkbox actions, and offer a link back to menus. If
   `shopping_list_not_found` is returned for a write and the next list read
   returns `null`, return to the live preview. If only the item is missing,
   refetch the list and report that the purchase changed.
3. Keep server state in React Query and overlay pending checkbox intentions by
   saved item ID. Disable additional writes on that row until it settles, while
   leaving other rows interactive. Treat the PATCH response as acknowledgment
   and update confirmed checklist data only from GET. Once acknowledged, keep
   the row's overlay until a GET started after the acknowledgment succeeds
   or fails. An in-flight GET requires a follow-up read. Clear the overlay on
   success and display the current server state, including any later check by
   another shopper. If that GET fails, show the last confirmed list with a
   stale status and a read retry. The write has already been saved.
4. Attempt checkbox writes once without automatic retry or background replay
   on reconnect. Send an offline tap to the same explicit unsaved state as a
   failed write, using an offline check or a mutation mode that attempts the
   request immediately. If a response could have been lost, refetch before
   retrying. Clear the unsaved intention if the desired state is already
   present, the menu was deleted, or the saved item ID disappeared. Otherwise
   send the desired state after the shopper chooses retry. Keep the last
   confirmed list visible during transient read failures, with a retry action.
5. In FE2, use `@rails/actioncable` with a consumer for the configured
   Rails API origin. Convert HTTP to `ws:` and HTTPS to `wss:` for `/cable`.
   Subscribe only while a valid shopping page is mounted, and unsubscribe on
   menu change or unmount. Keep the subscription lifecycle separate from list
   data and checkbox state so renders and locale switches preserve it.
6. In optional FE3, use the Greda dialog infrastructure to show the preview
   response and explain that changed purchases will be unchecked. A check may
   arrive after the preview opens and still be cleared if its purchase changed.
   Let shoppers cancel without writing. Disable confirmation while the apply
   request is pending. A stale-preview `409` keeps the saved checklist visible
   and prompts a fresh preview. After
   a successful apply, refetch the saved list through its own query. Update
   English and Spanish strings for each new control, status, and error as it
   lands. [Client instructions](../../client/AGENTS.md) · [Design system](../../DESIGN.md)

## Backend and frontend work split

**Backend owns** Rails routes, models, migrations, snapshot services,
controllers, channel, adapter configuration, and Rails tests. Update
`docs/api.md`, `docs/database.md`, and the server setup in `docs/development.md`
as part of implementation. Freeze the API contract and example responses before
client integration.

**Frontend owns** `client/` and `docs/client.md`. Extend the existing shopping
page and Greda receipt. Add API types and functions in `types.ts` and `api.ts`,
cache keys and mutation/subscription coordination in the menu query hooks, and
translations for start, refresh, regeneration, and failure states. Use separate
query keys for the live preview and saved list so recipe edits update only the
preview. Label the existing people-count save as a menu action. Once a list
starts, render its saved count. Expose **Refresh from menu** in optional FE3.
Any ingredient-to-recipe drilldown continues to show the current menu
and should be labeled accordingly. Show checks from the server and start each
new shared list unchecked. Update the Playwright fixtures and flows to match
the Rails contract.

**Integration** owns the contract handoff and multi-device acceptance run. A
shared set of JSON examples lets the frontend build against mocked requests
while the Rails endpoints are in progress. Connect both implementations before
running the multi-device acceptance cases.

## Verification for implementation agents

| Milestones | Rails coverage | Browser and integration coverage |
| --- | --- | --- |
| BE1 / FE1 | Test empty and missing menu reads, start and replay, stable error codes, nullable purchase fields, scoped item writes, no-op timestamps, source ingredient deletion, and regeneration cleanup. Exercise simultaneous starts and independent checks against separate database connections with committed setup. | Extend `client/tests/shopping-list.spec.ts` and shared fixtures for preview, start, reload, and definitive menu deletion. Delay a successful PATCH until after a newer GET returns and verify the newer check stays visible. Cover an offline tap without replay, a lost write response, and a saved write followed by a failed GET. Verify parallel starts and independent checks over real HTTP. |
| BE2 / FE2 | Test valid and invalid subscriptions, stream isolation by menu, broadcast after commit, and no broadcast on rollback or no-op. Test regeneration against the old menu ID. | Deliver an event during the first read and verify a follow-up read. Suppress an event and advance the visible-page timer to confirm recovery, then verify polling stops when hidden. Run the three-client deployment checkpoint and the offline read case in an installed PWA. |
| BE3 / FE3 | Test unchanged, changed, new, and removed items, name and category edits, name-only items, stale preview, check during preview, and a delayed write addressed to a replaced item. | Cover preview cancel, apply, stale conflict, and renamed or removed rows. Confirm a refresh reaches multiple clients while an unchanged purchase retains its latest check. |

Follow the repository's verification policy. During editing, add and review the
relevant tests without running them unless requested. When asked for focused
verification, run the relevant Rails test file and/or the following desktop
Playwright command sequentially. Use the full suites required by `AGENTS.md`
before committing. Record which checks used mocks and which used the running
Rails server.

```sh
bundle exec rails test test/controllers/shared_shopping_lists_controller_test.rb
```

```sh
cd client
npm run test:browser -- --workers=1 --project=desktop-chromium tests/shopping-list.spec.ts
```
