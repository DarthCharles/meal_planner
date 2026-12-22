---
version: 1
slug: "client-src-features-meals-mealform-tsx"
primary_target: "client/src/features/meals/MealForm.tsx"
related_targets: ["client/src/features/meals/IngredientManager.tsx","client/src/features/meals/PreferredDaysField.tsx","client/src/features/meals/RecipeWarnings.tsx"]
---

# Recipe editor (v2)

Mode: Operate. The add/edit recipe page, its own page and never a dialog.
Designed first for phone. Reference sketch:
`.impeccable/mocks/decision/editor-sheet.html` (phone, 390 × 844). The most
common edits are correcting quantities and adjusting the plan (servings,
meal times, preferred days).

## Direction contract

THESIS: The recipe reads the way it does in the preview, and each ingredient
is edited in its own sheet. The page is not a wall of fields: one row is open
at a time.

OWN-WORLD: Comal as it is. A cream page, the name in Lora, a tan plan summary
with meal-time badges (Lunch in light clay), and an ingredient list with quantities in terracotta
in a right-aligned column and a chevron per row. The row sheet is cream with
the Dialog shadow. It holds a − / + stepper, quick fraction keys (¼ ½ ⅓ ¾) as
tan tiles, the units as toggle pills, and a note field. Greda primitives only.

STORY: Tap a row, change the amount with the stepper, a fraction, or by
typing, choose the unit, then Done. Repeat for other rows, then Save. The
plan summary's Edit changes servings, meal times, and days. Add ingredient
opens the same sheet, empty.

FIRST VIEWPORT: The shared editor header (Back link, "Edit meal" title, scope note); the
app's sticky ActionBar at the bottom with the save error, Cancel, and Save
meal, as in the ingredient editor; the name; the tan summary "Lunch · Dinner · Any day · Serves 4"
with Edit; the ingredient rows of at least 48 px. With a sheet open: the page
dims and the sheet shows the ingredient name first, the stepper with the
fraction keys, the units with the package caption, the note, and a More
actions (…) menu beside Done.

FORM: List with a sheet per row, position 1 on the ranked list (the second
editor hand). seed:5ac1f998d3c00d39

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundaries and acceptance

The contract is `PUT /meals/:id` and `POST /meals`, as in
`docs/reference/api.md#create-and-update-a-meal`. The whole draft saves at
once, and the sheet's Done only changes the draft. The sheet also covers
choosing a catalog ingredient or a new one, and package availability:
Packages is offered only when the ingredient has a package size, with what one
package holds. It holds the ingredient name first, always visible (no
collapsible). Edit ingredient (in a new tab) and Remove live in the More
actions menu; Remove offers Undo for the last removal. Below the fold: Add ingredient, instructions,
recipe URL. The name is editable. On a failed save, the field message appears
beside its field, a rejected row reads "Check this ingredient", and its sheet
shows the field error. Warnings after a save are listed with Done. The only
overlay is the row sheet, and nothing stacks on it. On desktop, the same page
at the full page width, like the ingredient editor.

## Decided

- The quantity field has no placeholder.
- The ingredient name comes first in the sheet and is always visible; there is
  no Ingredient details disclosure.
- Edit ingredient and Remove are grouped in a More actions (…) menu beside
  Done; the menu shows only when it has an item.
- Separators use border-secondary; no rule above the first ingredient row.
- The editor uses the full page width, like the ingredient editor.

- No custom top bar: the editor uses the existing editor pattern, the shared
  header plus an ActionBar with Cancel and Save meal (the user's change after
  R2, 2026-12-21).

- The plan summary's Edit opens its own sheet: servings, meal times, the
  seven days with Clear all, and Done.
- The − / + step follows the unit: 1 for pieces, packages, and spoons; 50 for
  g and ml; ¼ for cups; 0.1 for kg and l.
- On desktop the row sheet is the same Drawer opening from the right.
- No reordering of rows in this work.
- The stepper is built in the editor from Greda Button and Input.
