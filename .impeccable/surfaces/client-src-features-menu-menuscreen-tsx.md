---
version: 1
slug: "client-src-features-menu-menuscreen-tsx"
primary_target: "client/src/features/menu/MenuScreen.tsx"
related_targets: ["client/src/features/menu/MenuView.tsx","client/src/features/menu/DayCard.tsx"]
---

# Home (v2)

Mode: Operate. Reference: `.impeccable/mocks/decision/ribbon-list.html`, phone,
390 × 844, mid-week, fully planned. Plan: `docs/plans/v2-screens/homepage-v2.md`.

## Direction contract

THESIS: Home answers one question, "what are we eating?". Today's meals are the
focal point at large size; every other day of the week is one tap or one short
scroll away. Home does nothing else: no planning, no editing.

OWN-WORLD: Comal as it is: cream surface, Fraunces for the title and day names,
DM Sans for everything else, Greda primitives and the Comal semantic roles.
Meal-type badges follow the Labeled Category Rule. No new colors, fonts,
textures, or illustration.

STORY: The day ribbon selects a day into the selected-day card (today by
default); it does not scroll. Past days sit behind one fold row that opens in
place and stays open for the session. Tapping a meal opens its recipe.
**Shopping list** opens this week's list.

FIRST VIEWPORT: Header with "This week", the dates, and an outlined
**Shopping list** button; the seven-cell ribbon with today filled in the action
color and past days muted; the selected-day card with the action-colored border
(Today Border Rule) and one large row per slot; then the past-days fold and the
start of the rest of the week as plain date-gutter groups separated by
hairlines, not cards.

## Boundaries and acceptance

Data from `GET /home?date=<local date>` only. Slots render in API order; never
assume three. A `meal_type_mismatch` slot carries a quiet text marker;
`outside_preferred_days` shows nothing. Long meal names wrap, never truncate,
in English and Spanish. States: Monday (no fold), Sunday (no rest-of-week),
no menu or no recipes (a short message pointing to Saved Menus or to adding a
recipe, no ribbon), loading skeletons in the screen's shape, load error with
Try again. Wide screens: the same page with a max width.
