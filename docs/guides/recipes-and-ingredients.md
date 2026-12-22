# Recipes and ingredients

[Project documentation](../../README.md)

Recipes (called meals in the API) are what the planner puts on
[menus](menus.md). Ingredients form one catalog shared by every recipe; the
[shopping list](shopping-lists.md) adds them up for a week.

A link to a recipe or ingredient preview or editor reopens it after you
[sign in](sign-in.md).

## Concepts

A **recipe** has:

| Field | Meaning |
| --- | --- |
| Name | Required and unique |
| Instructions | Optional |
| Recipe URL | Optional link, opened with **Open recipe** |
| Servings | Required, from 1 to 100. How many people the ingredient quantities serve. |
| Meal times | At least one. The planner only puts a recipe in slots of these meal times. |
| Preferred days | Optional. A toggle for each day and **Clear all**; no days or all seven means any day. |
| Ingredients | Optional rows of ingredient, quantity, unit, and note |

An **ingredient** belongs to the catalog that every recipe shares:

| Field | Meaning |
| --- | --- |
| Name | Unique, ignoring case, accents, and extra spaces. Renaming updates the name in every recipe and menu. |
| Shopping category | The department the shopping list groups it under, such as **Fruit & vegetables** or **Pantry**. New ingredients start as **Uncategorized**. |
| Buying fields | How you buy it; see [Buying fields](#buying-fields) |

## Browse recipes

**My Meals** groups active recipes by their first letter and shows their meal
times. Select a letter at the right to jump to that group. **#** groups names
that begin with a number, symbol, or a letter outside A–Z after accents are
removed. Combine name search and meal-time filters to narrow the list.
Search ignores case and accents. **Archived** switches to archived recipes
when any exist. The letters reflect the recipes shown and appear when there
are at least two groups.

Select a recipe to open its preview in a phone drawer or desktop dialog. The
preview leads with the ingredients, each with its quantity and note, under the
servings and ingredient count. Below them are the meal times, the preferred
days, and the instructions. **Edit meal** loads the current recipe into the
editor, and **Open recipe** appears when the recipe has a URL. An archived
recipe's preview is read only: it says it stays in the menus that already have
it and offers no **Edit meal**. If the recipe cannot load, use **Try again**.
Closing the preview returns to the same search, filters, and scroll position.

## Add or edit a recipe

**Add** in My Meals opens the editor for a new recipe. **Edit meal** in a
recipe's preview opens the editor on that recipe.

Editing a recipe changes it wherever it is used, including in past menus.

### Plan

The summary under the name shows the recipe's meal times, preferred days, and
servings. **Edit** opens a sheet to change them: servings with − and +, the meal
times, and the preferred days. **Done** applies the changes to the draft.

### Ingredient rows

Each row shows an ingredient's quantity, name, and note, such as `diced`.
Select a row to edit it in a sheet that opens from the bottom on a phone and
from the right on a wider screen. **Add ingredient** opens the same sheet,
empty. Changes in a sheet apply to the draft only with **Done**, and **Save
meal** saves the whole recipe. Leaving with unsaved changes, in the draft or in
an open sheet, asks first.

The sheet starts with the ingredient. Type its name to choose it from the
catalog. A name that is not in the catalog is offered as a new ingredient and
joins the catalog when the recipe is saved. The same ingredient can appear in
more than one row.

Quantities accept decimals and fractions such as `1/2`, `1 1/2`, and `½`, and
show as kitchen fractions such as `⅓ cup`. − and + step by the unit: 1 for
pieces, packages, teaspoons, and tablespoons, 50 for g and ml, ¼ for cups, and
0.1 for kg and l. The ¼, ½, ⅓, and ¾ keys set the quantity. The units are g, kg,
ml, l, teaspoons, tablespoons, cups, pieces, and packages.

**Packages** counts the ingredient's own package, such as cans, and is available
only for an ingredient with a package size: the sheet shows how much one
package holds. For an ingredient without one, or a new ingredient, choose
another unit, or set the package size in the ingredient's
[buying fields](#buying-fields) first.

**More actions** (…) holds **Edit ingredient**, which opens a catalog
ingredient in a new tab so the recipe draft stays open, and **Remove**.
Removing a row offers **Undo** for the last removal.

### When a save fails

When the API rejects a field, its message appears beside that field, a
rejected ingredient row reads **Check this ingredient** and its sheet shows the
message, and errors in the plan appear under its summary. The draft stays as
entered.

### Recipe warnings

A saved recipe can come back with warnings about likely mistakes: no
ingredients, the same ingredient twice with the same unit and note, an unusual
amount, a new ingredient whose name resembles one in the catalog, or an amount
the shopping list cannot convert to the unit the ingredient is bought in. The
editor then stays open on the saved recipe and lists them, with a link to edit
the ingredient a warning names. **Done** leaves the editor.

## Browse ingredients

**My Ingredients** groups the catalog by shopping category, starting with
**Uncategorized**. Each row shows its recipe count or **Unused**. Use name search
and shopping category to narrow the catalog. **Unused** appears below the filters
when any ingredients have no recipes and shows their total count. Select it to
browse those ingredients, or select **Back to ingredients** to return to the full
catalog. Both views use the same search and category filters.
Search ignores case and accents.

Select an ingredient to open its preview: a phone drawer or desktop dialog
headed by its shopping category and how you buy it. **Recipes**, open first,
shows how many recipes use the ingredient and lists them; select one to open
its preview, and going back returns to the same recipe. **Buying** shows the
shopping category, how you buy it, the package and its size when you buy it
by the package, and whether it is left off the shopping list. **Edit
ingredient** stays at the bottom. On phones, previews open at one height, so
switching tabs or moving between previews does not resize the drawer. Closing
the preview returns to the same search, filters, and scroll position.

## Add or edit an ingredient

**Add** in My Ingredients opens the editor for a new ingredient and keeps it
open after the first save. From an ingredient's preview, choose **Edit
ingredient** to change its category or other fields. **Choose category** on an
uncategorized row opens the editor with focus on **Shopping category**.
Cancelling the edit returns to the same search, filters, and scroll position.

**Save ingredient** saves every field at once.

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

## Merge or delete an ingredient

**Delete ingredient** appears only for ingredients no recipe uses; otherwise the
editor offers merging instead.

**Merge into another ingredient** moves every recipe row of this ingredient to
the ingredient chosen in **Ingredient to keep**, then deletes this one. After
confirming, the editor opens the kept ingredient and lists any moved rows the
shopping list cannot count yet, by recipe.

### When a merge is refused

Merging is refused when recipes measure this ingredient in packages and the
ingredient to keep has no package size; the message names those recipes.

## Related

- [Meal API](../reference/api.md#meals) and [recipe warnings](../reference/api.md#recipe-warnings)
- [Ingredient API](../reference/api.md#ingredients), [buying fields](../reference/api.md#buying-fields), and [merging](../reference/api.md#merge-ingredients)
- [How quantities are calculated](../reference/api.md#how-quantities-are-calculated)
- [Recipe and ingredient tables](../reference/database.md#recipes)
