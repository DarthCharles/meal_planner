# Recipes and ingredients

[Project documentation](../../README.md)

Recipes (called meals in the API) are what the planner puts on
[menus](menus.md). Ingredients come from one food list that every household
shares, plus the ingredients a household adds; the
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

An **ingredient** is either a food of the shared list or one of your
household's own:

| Field | Meaning |
| --- | --- |
| Name | Listed foods have a name in Spanish and in English, shown in the app's language. Your own ingredient has the one name you give it. |
| Shopping category | The store section the shopping list groups it under, such as **Fruit & vegetables** or **Pantry** |
| Buying fields | How your household buys it; see [Buying fields](#buying-fields) |

The name and section of a listed food cannot be changed. How it is bought is
your household's own answer.

## Add recipes from the cookbook

When **My Meals** has fewer than seven active recipes for breakfast, lunch, or
dinner, a notice shows how many more dishes would give you a week without
repeats. Choose **Choose from the cookbook** in the notice to find everyday
dishes you already cook. The notice also offers the cookbook when your library
is empty. Clear any search or meal-time filter to see the notice.
Open a dish’s preview to see its ingredients and instructions before choosing
it. Dishes you have already added are marked **Added**. The selected recipes
are copied into your library in your current app language. Previews and new
copies use the number of people currently set for your household. Each copy
keeps its servings and quantities if that setting changes later. Recipes you
write keep the servings and quantities you enter. You can edit a copy like
any other recipe, and add it again if it has been archived.

A household without active recipes or saved menus starts with the
[first-week steps on Home](menus.md#plan-your-first-week). When only past menus
remain and there are no active recipes, Home opens the cookbook on its own.

**Write my own recipe**, above the list, opens the recipe editor. Saving
returns to the cookbook with your selections. The recipe appears first under
each of its meal times, marked **Added**, until you leave the cookbook. It
counts when planning the week, so **Plan my week** works without choosing
anything else once your recipes can fill a day.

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
Saving or leaving a recipe you started from the cookbook returns to your
cookbook selections.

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

The sheet starts with the ingredient. Type to search the shared food list and
your household's own ingredients by name or other words for them, in Spanish or
English, ignoring accents. The plainest match comes first, and a match found by
another word or the other language says so. The list shows up to 50 matches. A
name that no ingredient has can be added with **Add "…" as your own** at the
end; it is created when the recipe is saved, without a store section, which you
set under Ingredients. Typing an ingredient's exact name and leaving the field
picks it. The same ingredient can appear in more than one row.

Quantities accept decimals and fractions such as `1/2`, `1 1/2`, and `½`, and
show as kitchen fractions such as `⅓ cup`. − and + step by the unit: 1 for
pieces, packages, teaspoons, and tablespoons, 50 for g and ml, ¼ for cups, and
0.1 for kg and l. The ¼, ½, ⅓, and ¾ keys set the quantity. The units are g, kg,
ml, l, teaspoons, tablespoons, cups, pieces, and packages.

**Packages** counts the ingredient's package, such as cans, and works only for
an ingredient your household buys in a package: the sheet shows how much one
holds. Otherwise the sheet says so and you choose another unit, or first say
how you buy it under Ingredients. A new ingredient is saved with another unit
first.

**More actions** (…) holds **See ingredient**, which opens it on the
Ingredients screen in a new tab so the recipe draft stays open, and **Remove**.
Removing a row offers **Undo** for the last removal.

### When a save fails

When the API rejects a field, its message appears beside that field, a
rejected ingredient row reads **Check this ingredient** and its sheet shows the
message, and errors in the plan appear under its summary. The draft stays as
entered.

### Recipe warnings

A saved recipe can come back with warnings about likely mistakes: no
ingredients, the same ingredient twice with the same unit and note, or an
unusual amount. The editor then stays open on the saved recipe and lists them.
**Done** leaves the editor.

## Browse ingredients

**My Ingredients** lists what your household uses or has answered: ingredients
with recipes, ingredients you have said how you buy or left off the list, and
your own. They are grouped by shopping category, starting with
**Uncategorized**, and sorted by name. Each row shows how you buy the
ingredient, when you have said, and its recipe count.

**Search any food** reaches the whole food list, by name or other words for a
food, in Spanish or English. Results appear under **In your kitchen** and then
**More foods**, which shows the first 20; type more letters to narrow it. When
no ingredient has exactly the typed name, **Add "…" as your own** follows.

The category filter narrows the list and the search. **Unused** appears when
some ingredients in your kitchen have no recipes; select it to browse only
those, and **Back to ingredients** to return.

Select an ingredient to open it: a phone drawer or desktop dialog headed by its
name and shopping category. **Recipes**, open first, counts and lists the
recipes that use it; select one to open its preview, and going back returns to
the same recipe. **Buying** asks [how you buy it](#buying-fields). Your own
ingredient also offers **Edit ingredient**. Closing returns to the same search,
filter, and scroll position.

### Buying fields

**How do you buy it?** decides how the shopping list counts the ingredient.
Nothing is selected until you answer.

| Choice | The shopping list |
| --- | --- |
| **By the piece** | Counts whole pieces |
| **By weight** | Shows grams or kilos |
| **In a package** | Counts packages. Choose the package (jar, can, bag, bottle, box, or package), how much one holds, and its unit (g, kg, ml, l, or pieces); all three are required. |
| **I don't put it on the list** | Skips it, for staples such as salt or water. Recipes keep it, and your previous answer is kept. |

With one of the first three choices you can add a **Brand**, shown on the
shopping line.

**Typical weights**, closed at first, states what one cup and one piece of the
food weigh, which the app uses to add up recipes that measure it in different
ways. For a food without a known weight, the app counts 240 g for a cup and
100 g for a piece. Select **Change** only if yours is different: the line becomes
a field, and saving shows your weight, marked as set by you. Empty the field to
go back to the typical weight. You can save a weight without choosing how you
buy the ingredient.

**Save** stays at the bottom, and the sheet stays open on **Buying**. Closing
it, going back, or opening a recipe with unsaved changes asks first; switching
tabs keeps them.

Recipes that measure an ingredient in packages need you to keep buying it in a
package. Any other choice is refused and the recipes are listed, with links.
**I don't put it on the list** is always accepted.

## Your own ingredients

**Add** in My Ingredients, or **Add "…" as your own** in its search, opens the
editor for a new ingredient with a name and a shopping category. Saving opens
the new ingredient, where you can say how you buy it. The name cannot repeat a
listed food or another of your ingredients.

**Edit ingredient** in an ingredient's sheet changes its name or category.
**Choose category** on an uncategorized row opens the editor with focus on
**Shopping category**. Renaming updates the name in every recipe and menu.

**Delete ingredient** appears there for an ingredient no recipe uses. Otherwise
the recipes that use it are listed, with links.

## Related

- [Meal API](../reference/api.md#meals) and [recipe warnings](../reference/api.md#recipe-warnings)
- [Ingredient API](../reference/api.md#ingredients) and [saving how an ingredient is bought](../reference/api.md#save-how-an-ingredient-is-bought)
- [How quantities are calculated](../reference/api.md#how-quantities-are-calculated)
- [Recipe and ingredient tables](../reference/database.md#recipes)
