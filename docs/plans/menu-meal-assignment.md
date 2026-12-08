# Plan: Edit scheduled meals in a saved menu

[Project documentation](../../README.md)

**Status: done; mobile edge-scrolling check pending.** Phase 1 (swaps) is on
`main` from `03bf570` (tap and keyboard swaps) through `e65aa05` (edit mode).
Phase 2 (replacement) landed in `db69d4d` and `adaa737`. It shipped with a
different contract from the one below: the picker offers only recipes unused
anywhere in the menu and saves through dedicated candidate and replacement
endpoints rather than a single-entry `PATCH`. The Milestone 5 touch
edge-scrolling checkpoint has not been recorded. The [menus guide](../features/menus.md)
and the [API reference](../api.md#scheduled-meal-changes) describe the current behavior.
The rest of this plan records the design as it was proposed.

The Rails API replaces one scheduled meal with a recipe from the meal pool or
swaps two scheduled meals on different days of the same saved menu.
Each operation keeps the menu and its days in place. A meal assignment is the
`DailyMeal` record that connects a meal to a slot on a saved day, such as
Tuesday's lunch. Its ID stays the same when the meal changes.

## Request

`PATCH /menus/:menu_id/meal_assignments` accepts an `assignments` array.
Each entry requires three positive integer IDs.

| Field | Meaning |
| --- | --- |
| `assignment_id` | ID of the existing assignment within this menu. |
| `expected_meal_id` | Meal ID the caller last read for that assignment. |
| `meal_id` | Meal ID to put in the assignment's slot. |

Send one entry to replace a meal. The replacement can come directly from the
meal pool.

```json
{
  "assignments": [
    { "assignment_id": 123, "expected_meal_id": 18, "meal_id": 42 }
  ]
}
```

Send two entries to swap occupied slots on different days of the same menu.
Each destination receives the other assignment's current meal.

```json
{
  "assignments": [
    { "assignment_id": 123, "expected_meal_id": 18, "meal_id": 42 },
    { "assignment_id": 456, "expected_meal_id": 42, "meal_id": 18 }
  ]
}
```

## Read and response

Each entry in a day's `meals` array includes the recipe's `id` and details,
along with its `assignment_id`, `meal_type_id`, and
`meal_type`. This applies to full menu responses, including `current_menu`
from `GET /menus/home`. An empty day has an empty `meals` array. See the
[API reference](../api.md#scheduled-meal-changes) for the full response example.

A successful patch returns `200 OK` with the full updated menu in `data`,
using the same representation as `GET /menus/:menu_id`. The configured meal
type order determines display order. The saved meal type identifies the slot
even when a preceding slot is empty. A meal without a confirmed slot has a
`null` type.

## Validation and persistence

- Scope each assignment lookup to the requested menu. The incoming meal must
  be tagged for the saved meal type. A meal with multiple tags is eligible
  for each corresponding slot.
- Check the final schedule on each affected day, including untouched slots.
  A meal may appear on several days and can appear only once per day.
- Check the expected meals and save all requested changes within one
  transaction. Update the assignments in place to preserve their IDs and meal
  types.
- Keep preferred weekdays advisory and preserve generation notices as
  historical snapshots. The live shopping list reflects replacements. A swap
  preserves the menu's ingredient totals because it preserves the scheduled
  meals and their occurrence counts.

The endpoint edits existing occupied assignments. Days and empty slots keep
their current state.

## Errors

| Status | Condition |
| --- | --- |
| `400 Bad Request` | The JSON syntax is malformed. Rails handles this response. |
| `404 Not Found` | The menu is missing or an assignment is missing from that menu. |
| `409 Conflict` | An assignment's current meal differs from `expected_meal_id`. Reload the menu before retrying. |
| `422 Unprocessable Entity` | The parsed payload is invalid, repeats an assignment, or describes a pair that is not a swap across two days. Also returned for an unknown replacement meal, unassigned slot, incompatible meal type, or duplicate meal on a day. |

Return localized messages using the existing `errors` envelope for parsed
requests. For example,
a stale edit returns `409` with a machine-readable code.

```json
{
  "code": "stale_assignment",
  "errors": {
    "assignments": ["The scheduled meal has changed. Reload the menu and try again."]
  }
}
```

## API acceptance cases

- Replace an occupied slot with an eligible meal from the pool. Verify the
  assignment ID persists, the updated meal is returned on later reads, and the
  shopping list reflects the replacement.
- Swap eligible meals across two days. Verify both destinations, the stable
  assignment IDs, and unchanged shopping totals.
- Reject an incompatible meal or a duplicate on either affected day without
  changing any assignments.
- Reject a stale request without changing either assignment. Replaying a
  successful swap with the original expected IDs returns `409`.
- Return `404` for a missing menu or an assignment from another menu. Reject
  duplicate assignment IDs and unsupported batch shapes with `422`.

## Phase 1 — Edit mode and swaps

- Open **Edit menu** on the weekly day cards in Home or Saved Menus, including
  past weeks. In browse mode, rows scroll freely and tapping a meal opens its
  recipe. Home's Today summary reflects saved changes through the same menu data.
- In edit mode, reveal grips for meals with an eligible partner. The bottom
  editing bar shows guidance, selection and save status, **Cancel** when a
  source is selected, and **Done**. Week navigation and shopping actions scroll
  with the page. **Done** exits edit mode. Each swap saves individually.
- Read assignment fields from each entry in `meals`. Use `assignment_id` as
  the drag identity and the saved meal type for the label and drop
  validation. Support configured meal types beyond the default three and
  keep rows with missing or malformed assignment metadata viewable.
- Accept a drop only on an occupied row on another day in the same menu.
  Check both destination meal types and check for duplicates among the
  other meals on both days. Support mouse and touch dragging, with edge
  scrolling for off-screen days. A canceled or invalid drop sends no request.
- Send one PATCH with both assignments on a valid drop. Keep the displayed
  schedule in place until the request succeeds and allow only one swap save
  at a time per menu. Clear the current drag when the selected menu changes.
- Apply the successful response to the cached menu details and Home's embedded
  menu. Preserve each language's generation notices. The shopping list's
  ingredient preview reads scheduled days from menu details and updates with
  that cache. A swap preserves shopping quantities, so it can reuse the cached
  receipt.
- Preserve HTTP status and error code in the API client. On `409`, or on
  `404` for a disappeared menu or assignment, refresh the relevant menu
  queries and show a localized message. Other failed saves keep the last
  confirmed schedule visible and show the error.

### Swap acceptance cases

- Verify that browse mode starts without grips and that a swipe over a meal
  row scrolls. Check that **Done** stays reachable in the editing bar at 320 px
  in English and Spanish, and that leaving edit mode restores browsing.
- Swap across days on Home and in an older week in Saved Menus. Verify each
  two-entry request, the confirmed result wherever the edited menu appears,
  and the updated scheduled days in the ingredient preview.
- Drag by touch to an off-screen day on the mobile layout. Verify edge
  scrolling and that a normal tap still opens the recipe.
- Cancel a drag or drop on an invalid target. Verify the schedule stays in
  place and no PATCH is sent. Verify a pending save blocks a second swap for
  that menu.
- Return a conflict or a missing menu or assignment from the API. Verify the
  client refreshes the menu and explains the failure without showing an
  unconfirmed swap.
- Render a day with a missing breakfast. Verify lunch keeps its correct
  label and eligibility.

## Swap implementation details

### Weekly card interaction

On Home and Saved Menus, keep the recipe button and add a separate Greda icon
button in edit mode beside each scheduled row with an eligible partner. The swap
handle has a 44 × 44 px target and a localized accessible name that includes
the recipe, weekday, and slot. Keep it visible on touch screens and preserve
room for long recipe names to wrap at 320 px. Use the existing Comal colors,
focus styles, and typography. Home's Today rows open the recipe preview. The
swap controls live in the weekly cards.

- Drag from the handle and release over any part of an eligible destination
  row. Highlight the source and eligible destinations once dragging starts.
  Give the hovered eligible row a distinct outline and allow the drag to pass
  over ineligible rows on the way to another day. Keep every row in its slot
  throughout the drag and while saving.
- A tap or Enter/Space on a handle selects that row. Activating an eligible
  destination row or its handle submits the swap. Reactivating the source or
  using **Cancel** in the editing bar clears the selection. Escape cancels
  either selection or drag. When a handle becomes unavailable, return keyboard
  focus to the same assignment's recipe button.
- Use the same destination rules for pointer and button interactions. Use an
  outline and an explicit selection state alongside color. Announce source
  selection, cancellation, save progress, completion, and errors through
  localized live feedback. Put visible save feedback near the destination when
  it is still present, with a screen-level notice when recovery removes the
  menu. Keep recipe access and navigation available during a save.

### API types and slot eligibility

Backend commit `9c08b40` stores the slot on `DailyMeal.meal_type_id` and
removes `position`. Rails orders rows by the configured meal type order, then
by meal type ID and assignment ID. An assignment that could not be backfilled
still has an `assignment_id` and returns `null` for both saved type fields.
For the shipped response and error envelope, see [Scheduled meals](../api.md#scheduled-meal-changes).

- In `client/src/types.ts`, define a scheduled recipe type extending `Meal`
  with `assignment_id`, `meal_type_id`, and `meal_type` in `Day.meals`.
  The shipped serializer includes all three fields. Allow absent fields
  defensively for older payloads, and model the saved type ID and description
  as nullable. Define the three numeric fields of a swap entry and model the
  client request as a pair of entries.
- In `DayCard.tsx` and `MenuHero.tsx`, render the server's meal order and
  label each row using its saved `meal_type`. Use the existing translations
  for breakfast, lunch, and dinner, show other configured descriptions with a
  neutral treatment, and use a localized generic label when there is no usable
  description. Use `assignment_id` as the React key for identified rows, with a
  fallback for legacy rows.
- Add a pure validator in `features/menu/mealSwaps.ts` that resolves source
  and destination by assignment ID from the same menu. Require distinct
  assignments, days, and recipe IDs, positive safe integer IDs, and nonempty
  saved type descriptions. Match each incoming recipe's `meal_types` against
  the saved type description of its destination. A recipe may have lost the
  tag for its current slot since the menu was saved. Check eligibility only
  at its destination, as Rails does. Check all other recipe IDs on both
  destination days, including rows with missing slot metadata. The saved
  type ID establishes that the slot is assigned, and Rails serializes the
  same unique type description for both slots and recipe tags. This lets
  the grid match configured types using only the menu response. Preferred
  weekdays remain advisory.
- Recheck the pair against the current menu at submission. Capture the
  assignment and recipe IDs when selecting the source and discard the gesture
  if the schedule changes under it. Build the two reciprocal entries from
  the validated rows, each with its own `expected_meal_id`.

### Drag-and-drop integration and component ownership

- Use the current dnd-kit React API. Add compatible `@dnd-kit/react`,
  `@dnd-kit/dom`, and `@dnd-kit/collision` versions when implementing and
  update the client lockfile with the dependency changes.
  [React quickstart](https://dndkit.com/react/quickstart/)
- Keep `MenuView.tsx` responsible for the weekly grid. Scope its
  `DragDropProvider` and shared swap controller to the rendered menu ID.
  In a scheduled row component rendered by `DayCard.tsx`, use
  `useDraggable` and `useDroppable` with the assignment ID, registering the
  separate swap button as the drag handle and the full row as the drop
  target. Use the swap mutation hook in Home and
  Saved Menus for submitting and reporting the save. Clear interaction
  state when the menu changes, the week picker opens, or the grid goes away.
- Configure dnd-kit's `PointerSensor` with a movement threshold so a
  quick press activates the swap button and mouse or touch movement begins
  a drag. Apply `touch-action: none` only to the handle. Keep Enter and
  Space on the native button selection path by configuring this provider
  with the pointer sensor only. Verify an activated drag consumes its click
  without opening a recipe or starting the two-button selection flow.
  [Sensor configuration](https://dndkit.com/react/guides/sensors/)
- Use `pointerIntersection` for full-row drop targets so releasing in a
  gap or over an ineligible row never falls through to a nearby eligible
  row. On drag end, ignore canceled operations and revalidate both assignment
  IDs against the current schedule before calling the same submit path as
  tap and keyboard selection. Use dnd-kit's `AutoScroller` for vertical
  document scrolling and verify it reaches and detects off-screen rows
  during a touch drag. Configure drag feedback without element movement or
  a drop animation and render the source and destination outlines using
  Comal styles. Verify cancellation on Escape, pointer interruption, and
  grid teardown.
  [Collision detection](https://dndkit.com/react/guides/collision-detection/) ·
  [AutoScroller](https://dndkit.com/extend/plugins/auto-scroller/) ·
  [Feedback configuration](https://dndkit.com/react/guides/feedback/)

### Save, cache, and recovery

- In `api.ts`, add `swapMenuMeals(menuId, assignments, locale)` for
  `PATCH /menus/:menu_id/meal_assignments`. Add an `ApiError` subclass that
  preserves HTTP status, optional string code, and the existing formatted
  error message. Capture the request language at submission. Use the EN/ES
  catalogs for swap labels, instructions, and recovery messages.
- In `features/menu/queries.ts`, add a swap mutation keyed by menu ID.
  Observe pending state across mounts with `useIsMutating` and check the
  mutation cache synchronously at submission to prevent a second request
  before the pending UI renders. Keep the lock through cache reconciliation
  or error recovery. Switching weeks cancels the gesture, and an already
  submitted save still reconciles the menu identified in its request.
- On success, reuse the cancellation and update behavior in
  `updateCachedMenus`, scoping writes to the returned menu ID. Cancel
  overlapping detail and Home reads before publishing the confirmed `days`
  from the response, and restart active reads that had no data to update.
  Copy in the confirmed schedule while keeping each cache entry's localized
  generation notices and unrelated data, such as the people count. Seed a
  missing detail entry with the full response only under the request locale.
  Home's Today summary and `IngredientMenuMeals.tsx` then pick up the new
  schedule from their existing data sources. Leave the cached shopping receipt
  and checked items available because the swap preserves ingredient totals.
- In `features/meals/queries.ts`, merge saved recipe fields into scheduled
  rows without replacing their assignment metadata. Apply the same rule in
  the mocked recipe-edit route so later edits leave the slot label and swap
  controls intact.
- For `409 stale_assignment` and `404`, invalidate the affected detail keys
  and Home keys embedding the affected menu. Distinguish the PATCH codes
  `menu_not_found` and `assignment_not_found` in localized feedback. A
  follow-up detail GET for a missing menu returns `404` with a string
  `errors` value. Also refresh summaries and Home pointers on `404`
  because a week may have been removed. Await the active reads and
  use the rendered schedule's query state to gate swaps during recovery.
  If its recovery read fails, keep the last confirmed data visible with the
  existing reload affordance and keep swapping disabled until a successful read.
  Preserve the localized failure notice if a missing menu disappears or
  Saved Menus selects a fallback week as a result of recovery. On other
  failures, keep the confirmed schedule and show the API message or localized
  generic failure. A retry is a new user action using the displayed schedule.

### Swap implementation milestones

Each milestone has a focused checkpoint. Run checks when requested. Use the
shared Playwright fixtures and one worker. Use the desktop Chromium project for
focused functional checks and the mobile Chromium project for the touch checkpoint.

#### Milestone 1 — Read and render saved slots

Add the scheduled recipe type and update Home's Today summary and the weekly
cards to use saved slot labels. Preserve assignment fields when a recipe edit
updates cached menus. Give fixture rows stable, unique assignment IDs, including
new IDs in helpers that clone days, and preserve the fields in mocked recipe
edits.

**Checkpoint.** Verify a lunch-only day, server order with a configured type
beyond the default three, an unassigned legacy row with null slot fields, and a
row from an older payload with absent fields. Check labels on Today and the
weekly cards and verify that recipe preview and a recipe edit still work with
the saved labels.

#### Milestone 2 — Save through tap and keyboard

Add the swap handle and selection flow, eligibility and payload logic, API
method and error metadata, and React Query mutation. Add the fixture PATCH
handler, request capture, and a deferred response. Wire confirmed responses
into the locale-keyed caches and keep the save lock per menu.

**Checkpoint.** Swap a meal on Today through Home's weekly grid and swap two
meals in an older saved week. Assert the two reciprocal PATCH entries,
stable slot labels, preserved notices in both languages, the updated menu
when switching screens, and the updated ingredient-preview weekdays with
the shopping checks intact. Verify the last confirmed schedule stays visible
while the save is pending and
a second save is blocked across navigation. Cover keyboard selection,
Escape, and focus, and use a valid pair with a configured slot type and a
retagged recipe that fits its new slot. Verify ineligible pairs cannot
submit, including the same day, the same recipe, incompatible types in
either direction, and a duplicate in either day's untouched rows.

#### Milestone 3 — Recover from failed saves

Add the localized failure feedback, query refreshes, retry behavior, and
mutation fixture overrides for errors and failed reads.

**Checkpoint.** Exercise `409 stale_assignment`, both PATCH `404` codes,
an ordinary save failure, and a failed recovery read. Assert the relevant
reads, the last confirmed schedule during recovery, and when swapping
becomes available again. Check that a missing-menu message remains visible
if the selected week disappears.

#### Milestone 4 — Add desktop drag and drop

Add dnd-kit and register the existing handles and row targets. Use the same
validator and submit path as Milestone 2. Configure pointer activation and
fixed-row feedback.

**Checkpoint.** Drag a valid pair using a mouse and assert the same two-entry
PATCH. Check that same-day or incompatible targets, gaps between rows,
cancellation, and changing weeks send zero PATCH requests. Verify a click
still enters selection mode and a completed drag does not also activate
either button.

#### Milestone 5 — Verify touch edge scrolling

Tune and verify dnd-kit's document auto-scrolling for the mobile weekly
layout. Update the weekly-menu workflow in `docs/client.md`.

**Checkpoint.** At the existing 320 px mobile width, start a Chromium touch
drag to an initially off-screen day. Verify edge scrolling reveals the
destination and that release submits the expected swap. Verify a quick
handle tap selects its row, a recipe tap opens the preview, and an interrupted
touch drag sends no PATCH. Inspect the controls at mobile, tablet, and
desktop widths when visual verification is authorized.

A full client pass includes `npm run build`,
`npm run test:browser -- --workers=1`, and
`npx tsc -p tsconfig.tests.json` from `client/`. The browser suite mocks the
API. Separately verify one valid client swap and one stale submission against
Rails when integration verification is authorized.

## Phase 2 — Replace a scheduled meal

Add a **Replace** action to occupied rows with a confirmed slot in **Edit menu**
on Home and Saved Menus. A slot can offer replacement even when there is no
eligible swap partner. Keep drag-and-drop available from the grips and retain
the bottom editing bar.

### Recipe picker

- Use the existing Greda dialog flow. Name the picker for the destination, for
  example **Replace Tuesday lunch**, and show the current recipe. Load the recipe
  pool when the picker opens. Provide search and localized loading, empty,
  no-match, and retry states.
- Offer recipes tagged for the saved slot type, including configured types.
  Exclude the current recipe and any recipe assigned elsewhere on that day.
  A recipe scheduled on a different day remains eligible. Preferred weekdays
  remain advisory.
- Select a recipe, then confirm with **Replace meal**. Keep the picker open
  while saving and display any error there. Canceling before submission makes
  no change. After success, close the picker, restore focus to the edited row
  at the same scroll position, and keep edit mode active.

### Save and refresh

- Use the [existing assignment endpoint](../api.md#scheduled-meal-changes) with one
  entry containing the slot's `assignment_id`, the current `expected_meal_id`,
  and the chosen `meal_id`. Share the per-menu save lock with swaps. Update
  the weekly cards and Today from the confirmed response while preserving the
  saved slot and localized generation notices.
- Refresh the affected menu's shopping list after a successful replacement so
  ingredient quantities and recipe usage reflect the confirmed schedule.
- On stale or missing assignments, reload the menu and require a new choice
  against the refreshed slot. If the slot or week is gone, explain why editing
  cannot continue. For other errors, keep the last confirmed schedule and let
  the user retry from the picker.

### Replacement checkpoint

- Verify replacement on Home and Saved Menus, including a slot with no swap
  partner. Check eligible and ineligible recipes, keyboard focus, and the
  320 px picker layout in English and Spanish.
- Verify that cancellation sends no request and confirmation sends one
  single-entry PATCH. Cover a pending save, a stale slot, and a failed request.
- Verify the confirmed meal on the weekly grid and Today when applicable, a
  stable slot ID and label, and refreshed shopping-list contents. Verify the
  replacement against Rails separately from the mocked browser suite when
  integration verification is authorized.
