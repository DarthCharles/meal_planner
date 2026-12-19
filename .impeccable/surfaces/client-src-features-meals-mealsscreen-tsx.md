---
version: 1
slug: "client-src-features-meals-mealsscreen-tsx"
primary_target: "client/src/features/meals/MealsScreen.tsx"
related_targets: ["client/src/features/meals/MealsView.tsx","client/src/features/meals/MealRow.tsx"]
---

# Meals library (v2)

Mode: Operate. Reference: `.impeccable/mocks/decision/meals-search.html`,
phone, 390 × 844, 86 recipes, no search. Plan:
`docs/plans/v2-screens/meals-v2.md`.

## Direction contract

THESIS: Search leads. The tan search panel with its meal-time chips is the
focal point; an A–Z list with a letter rail handles browsing a library of
40–150 recipes; adding a recipe is always one tap away.

OWN-WORLD: Comal as it is: cream surface, Lora title, Source Sans 3 rows, the tan
(secondary) panel, Greda primitives. Meal-time badges follow the Labeled
Category Rule and are never the only signal. No new colors, fonts, or textures.

STORY: Typing filters by name ignoring case and accents, combined with the
chip. As the list scrolls the panel collapses to a compact search bar.
**Archived · N** switches the same list into archived mode, with a way back.
The rail jumps to a letter's heading and shows only letters with results while
searching or filtering. A row opens a recipe preview in a phone drawer or
desktop dialog. Dismissing it preserves scroll, search, and filter.

FIRST VIEWPORT: Header with "Meals", the count, and a primary **+ Add recipe**;
the search panel; the Archived link when anything is archived; the first letter
groups with rows of at least 44 px; the rail at the right edge.

## Boundaries and acceptance

Data from `GET /meals` and `GET /meals?archived=true`. Rows show the name and
meal-time badges only. The count describes what is shown. Long names wrap;
badges stay visible. States: empty library (invitation, no panel or rail), no
results (names the query, one action clears all), loading skeletons, load error
with Try again. Restoring an archived recipe waits for a backend route. Shares
the screen header, search panel, grouped list, and row with Ingredients. Wide
screens: the same page with a max width.
