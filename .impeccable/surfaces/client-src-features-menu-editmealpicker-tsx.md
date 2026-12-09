---
version: 1
slug: "client-src-features-menu-editmealpicker-tsx"
primary_target: "client/src/features/menu/EditMealPicker.tsx"
related_targets: ["client/src/features/menu/ScheduledMealRow.tsx"]
---

# Menu edit mode and slot picker (v2)

Mode: Operate. References: `.impeccable/mocks/decision/edit-final.html` (edit
mode) and `edit-picker.html` (slot picker), phone, 390 × 844. Plan:
`docs/plans/v2-screens/menu-editing-v2.md`.

## Direction contract

THESIS: Reworking a whole week is fast. Edit mode makes every meal changeable in
place; each change saves at once with an Undo; one full-page picker handles both
swapping and replacing.

OWN-WORLD: The week page's layout and components, with a dark header bar
(`bg-foreground text-background`) labelled **Editing** so the mode is
unmistakable. Greda primitives, Toast for Undo. No new colors, fonts, or
textures, and no marks on changed slots.

STORY: **Change** on any slot row (the whole row is the target) opens the
picker as a full page: the slot, its current meal, one search field, **Swap with
another day** and **Replace with a recipe** sections with counts, and a small
random-pick action beside the search that proposes a recipe to review before
confirming. **Swap** or **Use** saves, closes the picker, and shows one Undo
toast, replaced by the next change and closed when edit mode ends. Preferred
days are not flagged. Back leaves the picker unchanged; **Done** leaves edit
mode. Past weeks can be edited.

FIRST VIEWPORT: Edit mode: the dark Editing bar with the week, the pinned
ribbon, day cards with badge, meal name, and Change on each row, the toast when
present, and the fixed "Changes save as you go" bar with **Done**. Picker: Back,
"Thursday, Dec 17 · Lunch", "Change lunch", Now, search, then both sections.

## Boundaries and acceptance

Every change sends the expected meal and renders from the returned menu. Undo
sends the reverse change. Errors: `stale_slot` reloads and says the slot
changed; `meal_already_scheduled` reloads the options; a missing menu or slot
leaves edit mode; an Undo to an archived meal says it cannot. Empty sections say
why. Long names wrap and actions stay visible. Wide screens: the same pages,
full width with a max width; the picker stays a page.
