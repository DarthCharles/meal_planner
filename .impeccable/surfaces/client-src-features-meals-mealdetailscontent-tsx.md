---
version: 1
slug: "client-src-features-meals-mealdetailscontent-tsx"
primary_target: "client/src/features/meals/MealDetailsContent.tsx"
related_targets: ["client/src/features/navigation/PreviewController.tsx","client/src/features/meals/MealDetails.tsx"]
---

# Recipe preview (v2)

Mode: Operate. The content of the recipe preview that opens from a Meals row:
a phone drawer, a dialog on desktop. Reference sketch:
`.impeccable/mocks/decision/preview-mise.html` (phone, 390 × 844).
The user opens it to check a recipe quickly and to go on to edit it.
Ingredients come first. A typical recipe has 5–10 ingredients and short
instructions.

## Direction contract

THESIS: The ingredients are the recipe. The preview opens on a two-column
grid of ingredient tiles, quantity first. It refuses the category default of
a labeled list of fields.

OWN-WORLD: Comal as it is. Cream ground, raised-cream tiles with the Subtle
shadow, quantities in Lora in terracotta with the unit in Source Sans 3 beside
them, and a tan plan strip; the Lunch badge is light clay (accent) everywhere. Meal-time badges follow the Labeled Category Rule.
No new colors, fonts, or textures.

STORY: The visitor sees what the recipe takes and how much, for how many
servings, and when it gets planned. They then choose **Edit meal**, or
**Open recipe** when the recipe has a URL.

FIRST VIEWPORT: Drawer handle; the name in the shared dialog title (Greda) with close; "4
servings · 8 ingredients"; the tile grid (the quantity at 24 px, the name, and
the note in caption); the tan strip with meal-time badges and the preferred
days ("Any day" when none); short instructions. A fixed dock holds Open recipe
(secondary) and Edit meal (primary).

FORM: Mise en place tile grid, position 5 on the ranked list. seed:17b0a6142a3751e2

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundaries and acceptance

Data from `GET /meals/:id`. Kitchen fractions as in `quantity.ts`. A
`package` row names its package (`1 can`). Long names and notes wrap inside
the tile, and the tile grows. With no ingredients, the grid is replaced by one
line saying so. Open recipe appears only with `recipe_url`. Long
instructions continue below the strip, and the dock stays fixed. States:
loading skeleton tiles, and a load error with Try again. Closing keeps the
Meals search, filter, and scroll position. On desktop, the same content in a
dialog: three columns of tiles when the width allows. No second preview
stacked on top.

## Decided

- Archived recipe: read only, with an Archived line; the dock keeps only
  Open recipe when there is a URL.
