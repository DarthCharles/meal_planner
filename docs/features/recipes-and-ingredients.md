# Recipes and ingredients

[Project documentation](../../README.md)

Recipes (called meals in the API) are what the planner puts on
[menus](menus.md). Ingredients form one catalog shared by every recipe; the
[shopping list](shopping-lists.md) adds them up for a week.

## Recipes

A recipe has:

| Field | Meaning |
| --- | --- |
| Name | Required and unique |
| Instructions | Optional |
| Recipe URL | Optional link, opened from the recipe preview with **Open recipe** |
| Servings | Required, from 1 to 100. How many people the ingredient quantities serve. |
| Meal times | At least one. The planner only puts a recipe in slots of these meal times. |
| Preferred days | Optional. A toggle for each day and **Clear all**; no days or all seven means any day. |
| Ingredients | Optional rows of ingredient, quantity, unit, and note |

**My Meals** lists every recipe with its meal times. Search by name and filter by
meal time. Select a recipe to preview it, and choose **Edit meal** in the
preview to change it. **+ Add meal**, or **Add a meal** in the header's **Menu**,
creates one. The preview of an archived recipe, opened from a menu that still
has it, says that it is archived.

Editing a recipe changes it wherever it is used, including in past menus.

[Meal API](../api.md#meals)

### Ingredient rows

Each row names an ingredient, a quantity, a unit, and an optional note such as
`diced`. Quantities accept decimals and fractions such as `1/2`, `1 1/2`, and `½`,
and show as kitchen fractions such as `⅓ cup`. The units are g, kg, ml, l,
teaspoons, tablespoons, cups, pieces, and packages.

Type an ingredient's name to choose it from the catalog. A name that is not in
the catalog is offered as a new ingredient and joins the catalog when the recipe
is saved. The same ingredient can appear in more than one row.

**Packages** counts the ingredient's own package, such as cans, and is available
only for an ingredient with a package size: the row shows how much one package
holds. For an ingredient without one, or a new ingredient, the row asks for
another unit; set the package size in the ingredient's
[buying fields](#buying-fields) first.

**Edit ingredient** in the row's **Ingredient details** opens the ingredient in
a new tab, so the recipe draft stays open.

Removing a row offers **Undo**.

### Saving

When the API rejects a field, its message appears beside that field, and a
rejected ingredient row reads **Check this ingredient**; the draft stays as
entered.

A saved recipe can come back with warnings about likely mistakes: no
ingredients, the same ingredient twice with the same unit and note, an unusual
amount, a new ingredient whose name resembles one in the catalog, or an amount
the shopping list cannot convert to the unit the ingredient is bought in. The
editor then stays open on the saved recipe and lists them, with a link to edit
the ingredient a warning names. **Done** leaves the editor.

[Recipe warnings API](../api.md#recipe-warnings)

## Ingredients

**My Ingredients** lists the catalog with how many recipes use each ingredient,
or **Unused**. Search by name. Select an ingredient to see the recipes that use
it, and choose **Edit ingredient** to change it. **+ Add ingredient** creates one
and keeps its editor open after the first save.

| Field | Meaning |
| --- | --- |
| Name | Unique, ignoring case, accents, and extra spaces. Renaming updates the name in every recipe and menu. |
| Shopping category | The department the shopping list groups it under, such as **Fruit & vegetables** or **Pantry**. New ingredients start as **Uncategorized**. |
| Buying fields | How you buy it; see below |

**Save ingredient** saves every field at once.

**Delete ingredient** appears only for ingredients no recipe uses; otherwise the
editor offers merging instead.

[Ingredient API](../api.md#ingredients)

### Buying fields

**How do you buy it?** decides how the shopping list counts the ingredient.

| Field | Meaning |
| --- | --- |
| Shopping lists count it | **By the piece**, **By weight** (grams), **By volume** (millilitres), or **By the package** |
| Package | Jar, can, bag, bottle, box, or package. Required when counted by the package. |
| Contents of one package and its unit | How much one package holds, in g, ml, or pieces. Enter both or neither. |
| Weight of one piece in grams | Lets recipes in grams and recipes in pieces add up together |
| Grams per millilitre | Lets recipes by weight and by volume add up together |
| Leave it off shopping lists | For staples such as salt or water: recipes keep it, shopping lists skip it |

The amounts accept positive numbers up to 1,000,000. When recipe amounts
cannot be converted to the unit the ingredient is counted in, the shopping
list shows them separately and names the field that would combine them.

[Buying fields API](../api.md#buying-fields) ·
[How quantities are calculated](../api.md#how-quantities-are-calculated)

### Merge ingredients

**Merge into another ingredient** moves every recipe row of this ingredient to
the ingredient chosen in **Ingredient to keep**, then deletes this one. After
confirming, the editor opens the kept ingredient and lists any moved rows the
shopping list cannot count yet, by recipe.

Merging is refused when recipes measure this ingredient in packages and the
ingredient to keep has no package size; the message names those recipes.

[Merge API](../api.md#merge-ingredients)
