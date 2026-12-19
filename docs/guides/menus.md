# Weekly menus

[Project documentation](../../README.md)

A menu plans one Monday–Sunday week. Each day has a slot for every meal time
(breakfast, lunch, and dinner), and each slot holds one recipe.
Menus are shared within your household.

## Concepts

| Term | Meaning |
| --- | --- |
| Slot | One meal time on one day, such as Tuesday lunch. A slot keeps its meal time when its recipe changes. |
| Meal time | A meal type, such as lunch. A recipe can fill a slot only if it is tagged with that meal time. |
| Preferred days | Days a recipe should be planned on. Recipes without preferred days suit any day. |
| People count | How many people the menu feeds. The shopping list scales recipes to it. A new menu starts with the [household](#set-the-household-size) count. |

## Plan next week

Open **Saved Menus** and find the **Next week** card above your saved weeks.

- **Plan next week** creates that week's menu.
- When the week already has a menu, **View next week’s menu** selects that
  week, and **Regenerate menu** replaces it. Regenerating asks for
  confirmation, because it replaces the planned meals. A shopping list already
  started keeps its checkmarks and offers to
  [update](shopping-lists.md#update-a-list-after-the-menu-changes).

The planner fills every slot with a recipe tagged for its meal time and never
repeats a recipe within a day. It plans as few recipes outside their preferred
days as it can, then repeats recipes as little as it can, then uses as few
recipes from nearby weeks as it can, and picks at random among equally good
menus. Archived recipes are left out. Planning fails with a message naming the
meal times that lack enough recipes when the library cannot fill every slot
with a different recipe each day.

Saved Menus uses the device's local date to find the coming Monday–Sunday.

## See today and this week

Home opens on **This week**, with today's meals in the selected day card.

- Choose a day in the date ribbon to see its date and meals. The meal time
  appears above each recipe name. Choose a meal to open its recipe.
- The rest of the week appears in one card below the selected day. Expand
  the **Past days** row at the end of the page to see earlier days. The row
  lists the dates it covers and remembers its state until you reload.
- **Shopping list** opens the week's [shopping list](shopping-lists.md).

When the current week has no menu, **Browse saved menus** takes you to planning
or another saved week. If you have no active recipes, Home offers **Add your
first recipe**.

## Browse saved menus

Saved Menus lists every menu, newest week first, labeled **Upcoming**,
**Current**, or **Past** relative to the device's date. Selecting a week shows
its days and a link to its shopping list.

Menus show recipes as they are now: editing a recipe changes it in every menu,
past ones included.

Below 760 px wide, Saved Menus opens on the selected week; **Change week** opens
the list of weeks. From 760 px, the list and the selected week appear side by side.

## Edit a menu

In Saved Menus, select a week and choose **Edit menu**. You can edit past weeks.
Changes save as you make them. Choose **Done** to stop editing.
Editing changes recipes in slots and never adds or removes slots.

Use the arrows beside a scheduled meal to search for a recipe by name. Search
ignores accents. The picker shows unused recipes that fit the meal time and
scheduled recipes that can swap with the selected slot. Each scheduled option
shows its day. If a recipe is available to swap from more than one slot, choose
the occurrence you want to move.

- Select a scheduled recipe, review the two meals and slots, then choose
  **Swap meals** to exchange them. Both recipes must fit the other slot's meal
  time. Swaps are between different days and keep each recipe unique within a day.
- Select an unused recipe, then choose **Replace meal**. **I’m feeling lucky**
  picks a random unused recipe for you to review. Preferred days do not limit
  either choice.
- Choose **Close** or press Escape before confirming to leave the menu as it was.

### When a save fails

Swaps and replacements save one at a time for each menu. If someone else changed
the menu first, the app reloads it and explains that the menu changed; make the
change again on the updated menu. If the menu or slot no longer exists, the app
says so. Other failures leave the menu as it was so you can try again.

Both changes update the live shopping list. A list that shopping has already
started on keeps its saved items and offers to
[update](shopping-lists.md#update-a-list-after-the-menu-changes) when the
change affects them.

## Set the household size

Open **Household** in the header's **Menu** and use the **New menus cook for**
stepper to set a count from 1 to 100. Each tap saves automatically after a
short pause. New menus and their shopping lists start with this count. To
change the count for one menu, choose **Adjust** on its
[shopping list](shopping-lists.md).

## Related

- [How menu generation works](../concepts/menu-generation.md)
- [Generate a menu API](../reference/api.md#generate-a-menu) and [scheduled generation](../development/backend.md#schedule-menu-generation)
- [Scheduled meal changes API](../reference/api.md#scheduled-meal-changes)
- [Settings API](../reference/api.md#settings)
- [Menu tables](../reference/database.md#menus)
