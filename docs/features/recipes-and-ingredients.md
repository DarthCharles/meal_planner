# Recipes and ingredients

[Project documentation](../../README.md)

Recipes (called meals in the API) are what the planner puts on
[menus](menus.md). Ingredients form one catalog shared by every recipe; the
[shopping list](shopping-lists.md) adds them up for a week.

## Recipes

A recipe has:

| Field | Meaning |
| --- | --- |
| Name and instructions | Required |
| Recipe URL | Optional link, opened from the recipe preview with **Open recipe** |
| Servings | Required. How many people the ingredient quantities serve. |
| Meal times | At least one. The planner only puts a recipe in slots of these meal times. |
| Preferred days | Optional. A toggle for each day and **Clear all**; no days or all seven means any day. |
| Ingredients | Optional rows of ingredient, quantity, unit, and note |

**My Meals** lists every recipe with its meal times. Search by name and filter by
meal time. Select a recipe to preview it, and choose **Edit meal** in the
preview to change it. **+ Add meal**, or **Add a meal** in the header's **Menu**,
creates one.

Editing a recipe changes it wherever it is used, including in past menus.

[Meal API](../api.md#meals)

### Ingredient rows

Each row names an ingredient, a quantity, a unit, and an optional note such as
`diced`. Quantities accept decimals and fractions such as `1/2`, `1 1/2`, and `½`.

Type an ingredient's name to choose it from the catalog. A name that is not in
the catalog is offered as a new ingredient and joins the catalog when the recipe
is saved. The same ingredient can appear in more than one row.

Choosing a container unit (jar, bag, can, bottle, or package) opens the row's
**Ingredient details**:

- If the ingredient already has a saved package size, the details show it.
- Otherwise, **Package size (optional)** records how much one container holds.
  Saving the recipe stores it as the ingredient's buying preference, bought in
  that container.

**Edit ingredient** in the details opens the ingredient in a new tab, so the
recipe draft stays open.

Removing a row offers **Undo**.

## Ingredients

**My Ingredients** lists the catalog with how many recipes use each ingredient,
or **Unused**. Search by name. Select an ingredient to see the recipes that use
it, and choose **Edit ingredient** to change it. **+ Add ingredient** creates one.

| Field | Meaning |
| --- | --- |
| Name | Unique, ignoring case, accents, and extra spaces. Renaming updates the name in every recipe and menu. |
| Shopping category | The department the shopping list groups it under, such as **Fruit & vegetables** or **Pantry**. New ingredients start as **Uncategorized**. |
| Buying preference | How you buy it; see below |

**Delete ingredient** appears only for ingredients no recipe uses.

[Ingredient API](../api.md#ingredients)

### Buying preference

**How do you buy this ingredient?** decides how the shopping list shows it.
The preference saves separately from the name and category, with
**Save buying preference**.

| Choice | Shopping list amount |
| --- | --- |
| Use recipe measurements | The recipes' own units, added up in g, ml, or pieces |
| By the piece | Whole pieces |
| By weight | Grams |
| By volume | Millilitres |
| In a package | Number of the chosen package type: jar, bag, can, bottle, or package |

Two optional amounts help the list convert recipe units:

- **Weight of one piece** (piece, weight, and volume choices) lets recipes in
  grams and recipes in pieces add up together.
- **Contents per package** (package choice) lets recipes in grams, millilitres,
  or pieces count as packages.

When recipe amounts cannot be converted to the chosen unit, the shopping list
shows the ingredient by name without an amount.

[Buying fields API](../api.md#buying-fields) ·
[How quantities are calculated](../api.md#how-quantities-are-calculated)
