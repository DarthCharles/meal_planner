---
version: 1
slug: "client-src-features-ingredients-ingredientusage-tsx"
primary_target: "client/src/features/ingredients/IngredientUsage.tsx"
related_targets: ["client/src/features/menu/IngredientMenuMeals.tsx","client/src/features/navigation/PreviewController.tsx"]
---

# Ingredient preview (v2)

Mode: Operate. The preview that opens from a My Ingredients row, and from a
shopping list line (where it shows only the menu's recipes). Phone drawer,
desktop dialog.

## Direction contract

THESIS: Two questions, two tabs. The preview answers which recipes use this
ingredient (open on entry) and how it is bought, instead of a help line and a
column of links.

OWN-WORLD: Comal as it is. Cream ground, Greda Tabs as Greda draws them (the
selected tab in terracotta, the count inheriting its foreground), rows split by border-secondary hairlines with no rule above
the first, and a primary Edit ingredient docked at the bottom, like Edit meal in the recipe preview.

STORY: The visitor sees how many recipes use the ingredient and which, opens
one, and comes back to the same row; on Buying they check its category, how
it is bought, and its package; Edit ingredient takes them to the editor.

FIRST VIEWPORT: The dialog title (the ingredient name) with close; a caption
"Produce · by the piece" (category · how it is bought); the tabs Recipes 14 |
Buying; the recipe rows (name, chevron; in the shopping list, the menu days
in caption under the name) scrolling in the body; Edit ingredient fixed in
the footer dock.

FORM: Recipes and Buying in tabs, position 7 on the ranked list. seed:a69a13f4ff2892c7

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundaries and acceptance

- Rows show the recipe name only: no meal-time badges (the API returns only
  id and name, and the user chose not to change it).
- Buying is read only: shopping category, how it is bought, the package and
  its size when bought by package, and "Left off the shopping list" when it
  is. No conversions (grams per piece or ml).
- The shopping list uses the same tabs; Recipes lists only the menu's recipes
  with their days.
- Returning from a recipe preview selects Recipes and focuses that row.
- Empty, removed, loading, and error states keep their current messages.
- Greda primitives only; no className overrides of Greda components.

## Decided

- Tabs over the other two dealt structures (a recipe cloud, a searchable list).
- Buying shows the purchase card without conversions.
- The shopping list keeps the same tabs.
- No meal-time badges on recipe rows.
