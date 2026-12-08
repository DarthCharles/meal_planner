# Weekly menus

[Project documentation](../../README.md)

A menu plans one Monday–Sunday week. Each day has a slot for every meal time
(breakfast, lunch, and dinner by default), and each slot holds one recipe.
Menus are shared by everyone using the same API.

## Concepts

| Term | Meaning |
| --- | --- |
| Slot | One meal time on one day, such as Tuesday lunch. A slot keeps its meal time when its recipe changes. |
| Meal time | A meal type, such as lunch. A recipe can fill a slot only if it is tagged with that meal time. |
| Preferred days | Days a recipe should be planned on. Recipes without preferred days suit any day. |
| Generation notice | A note on a menu naming a recipe that was planned outside its preferred days, and when |
| People count | How many people the menu feeds. The shopping list scales recipes to it. |

## Plan next week

Home shows a **Next week** card with the dates of the coming Monday–Sunday.

- **Plan next week** creates that week's menu.
- When the week already has a menu, **View next week’s menu** opens it in Saved
  Menus, and **Regenerate menu** replaces it. Regenerating asks for
  confirmation, because it replaces the planned meals and deletes the week's
  saved shopping list and its checkmarks.

The planner fills every slot with a recipe tagged for its meal time and never
repeats a recipe within a day. It plans as few recipes outside their preferred
days as it can, then repeats recipes as little as it can, and picks at random
among equally good menus. Planning fails with a message when the library cannot
fill every slot with a different recipe each day.

When a recipe had to go outside its preferred days, the menu shows **Some day
preferences needed a fallback** with one generation notice per case. Notices
describe the recipe as it was when the menu was planned.

The week is based on UTC: the next week starts on the first Monday after the
current UTC date. If that week changes while the confirmation is open, the
planner asks you to check the new dates.

[Generation rules](../api.md#generate-a-menu) · [Scheduled generation](../development.md#scheduled-generation)

## Today and this week

Home shows the menu that covers the device's local date:

- **Today’s menu** lists today's recipes. When today has none, Home says
  **Nothing planned for today** and names the next day with planned meals.
- **This week** shows a card for each day, with today's card marked.
- **Shopping list** opens the week's [shopping list](shopping-lists.md).

When no menu covers today, Home offers **Browse saved menus** and, if next week
is not planned yet, a button to add a recipe. With an empty recipe library,
Home asks you to add your first recipe before planning.

## Saved menus

Saved Menus lists every menu, newest week first, labeled **Upcoming**,
**Current**, or **Past** relative to the device's date. Selecting a week shows
its days and a link to its shopping list.

Menus show recipes as they are now: editing a recipe changes it in every menu,
past ones included.

Below 760 px wide, Saved Menus opens on the selected week; **Change week** opens
the list of weeks. From 760 px, the list and the selected week appear side by side.

## Edit a menu

Choose **Edit menu** on the weekly cards, on Home or in Saved Menus, including
past weeks. Changes save as you make them; choose **Done** to stop editing.
Editing changes recipes in slots and never adds or removes slots.

A bar at the bottom of the screen shows the selected recipe, save progress, and
**Cancel** and **Done**.

### Swap two recipes

Swap the recipes of two slots on different days:

- Drag a recipe by its grip and release it on an outlined recipe on another day, or
- select a recipe's grip, then choose **Swap here** beside a recipe on another day.

Each recipe must be tagged for the other slot's meal time, and neither day can
end up with the same recipe twice. Press Escape or choose **Cancel** to cancel
a selection or a drag.

### Replace a recipe

Choose **Replace meal** beside a slot to pick a recipe that is not anywhere in
this week's menu and is tagged for the slot's meal time. Preferred days do not
limit the choice.

- Search by name; the search ignores accents.
- **I’m feeling lucky** selects a random eligible recipe.
- **Replace meal** saves the selection; **Close** leaves the slot as it was.

### When a save fails

Swaps and replacements save one at a time for each menu. If someone else changed
the menu first, the app reloads it and explains that the menu changed; make the
change again on the updated menu. If the menu or slot no longer exists, the app
says so. Other failures leave the menu as it was so you can try again.

A swap keeps the shopping list's quantities and checks. A replacement updates
the live shopping list; a list that shopping has already started on keeps its
saved items.

[Scheduled meal changes API](../api.md#scheduled-meal-changes)
