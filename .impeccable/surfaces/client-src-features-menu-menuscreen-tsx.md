---
version: 1
slug: "client-src-features-menu-menuscreen-tsx"
primary_target: "client/src/features/menu/MenuScreen.tsx"
related_targets: ["client/src/features/menu/HomeWeek.tsx"]
---

# Home (v2)

Mode: Operate. References: `.impeccable/mocks/decision/home-refined-end.html`
and `home-refined-open.html` (past days open), phone and desktop, mid-week.
Plan: `docs/plans/redesign-v2-screens/home.md`.

## Direction contract

THESIS: Home answers one question, "what are we eating?". Today's meals are the
focal point at large size; every other day of the week is one tap or one short
scroll away. Home does nothing else: no planning, no editing.

OWN-WORLD: Comal as it is: cream surface, Fraunces for the title and day names,
DM Sans for everything else, Greda primitives and the Comal semantic roles.
Meal times are plain text, never colored badges. No new colors, fonts,
textures, or illustration.

STORY: The day ribbon selects a day into the selected-day card (today by
default); it does not scroll. Past days sit behind one fold row at the end of
the page that opens in place and stays open for the session. Tapping a meal
opens its recipe. **Shopping list** opens this week's list.

FIRST VIEWPORT: Header with "This week" in title type, the dates, and an
outlined **Shopping list** button; the seven-cell ribbon; the selected-day card
(`border-secondary`) with "Today" in display type and a large name per slot
under its meal time; then the rest of the week in one white card. The past-days
row closes the page without a background; its opened days sit in a white card.
On wide screens today's meals and the remaining days run in columns.

## Boundaries and acceptance

Data from `GET /home?date=<local date>` only. Slots render in API order; never
assume three. A `meal_type_mismatch` slot carries a quiet text marker;
`outside_preferred_days` shows nothing. Long meal names wrap, never truncate,
in English and Spanish. States: Monday (no fold), Sunday (no rest-of-week),
no menu or no recipes (a short message pointing to Saved Menus or to adding a
recipe, no ribbon), loading skeletons in the screen's shape, load error with
Try again. Wide screens: the same page with a max width.
