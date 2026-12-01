# Menu meal assignment plan

**Status** Backend implemented. Client work proposed.

Add a Rails API endpoint that replaces one scheduled meal with a recipe from the
meal pool or swaps two scheduled meals on different days of the same saved menu.
Each operation keeps the menu and its days in place. A meal assignment is the
`DailyMeal` record that connects a meal to a slot on a saved day, such as
Tuesday's lunch. Its ID stays the same when the meal changes.

The first client release adds cross-day drag-and-drop swaps. Replacing a meal
from the recipe pool is planned for a later client release.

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
[API reference](api.md#scheduled-meals) for the full response example.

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

## First client release

- Enable dragging between occupied meal rows on the existing weekly day cards
  in Home and Saved Menus, including past weeks. Home's Today summary reflects
  the saved changes through the same menu data.
- Read assignment fields from each entry in `meals`. Use `assignment_id` as
  the drag identity and the saved meal type for the label and drop
  validation. Keep rows with missing or unrecognized assignment metadata
  viewable and require valid metadata for dragging.
- Accept a drop only on an occupied row on another day in the same menu.
  Check both destination meal types and check for duplicates among the
  other meals on both days. Support mouse and touch dragging, with edge
  scrolling for off-screen days. A normal tap opens the recipe. A canceled
  or invalid drop sends no request.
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

## Client acceptance cases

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
