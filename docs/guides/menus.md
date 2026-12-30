# Weekly menus

[Project documentation](../../README.md)

A menu plans one Monday–Sunday week. Each day has a slot for every meal time
(breakfast, lunch, and dinner), and each slot holds one recipe.
Menus are shared within your household.

## Concepts

| Term           | Meaning                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Slot           | One meal time on one day, such as Tuesday lunch. A slot keeps its meal time when its recipe changes.                                           |
| Meal time      | A meal type, such as lunch. A recipe can fill a slot only if it is tagged with that meal time.                                                 |
| Preferred days | Days a recipe should be planned on. Recipes without preferred days suit any day.                                                               |
| People count   | How many people the menu feeds. The shopping list scales recipes to it. A new menu starts with the [household](#set-the-household-size) count. |

## Plan your first week

When your household has no active recipes or saved menus, Home asks how many
people eat at home. The number is saved for future menus. Choose **Continue**,
then choose the dishes you already cook for breakfast, lunch, and dinner. Home
then keeps your choices until you finish or leave Home, including when another
household member adds a recipe or a new week starts. Reloading starts at the
number of people when your household is still empty.

These steps fill the screen, without the header and its **Menu**; the header
returns when Home shows your week. The first step offers **ES**, **EN**, and
**Sign out**.

**Write my own recipe**, above each list, opens the recipe editor with that
step's meal time already chosen; you can change it. Saving
returns you to the same step, with the recipe first in the list of each of its
meal times, checked and marked **Added**. Recipes that another household member
saves meanwhile appear the same way. Added recipes count toward the meal times
they cover.

To move on without a dish for breakfast or lunch, choose **Skip step** in the
bottom bar. Choose at least one different recipe for each meal time to get a
full menu. Seven choices per meal time give the planner enough variety for a
week without repeating dishes. On the last step, **Plan my week** saves your
choices, then plans the week that's current when the recipes finish saving if
it still needs a menu. It also plans when your own recipes are enough and you
chose nothing else. When a menu is created, Home shows it with **View shopping
list**. You can also add an incomplete selection with **Add recipes** and plan
later. When you have nothing left to add and no week to plan, choose **Go to my
menu**. If planning fails, your recipes stay in **My Meals**, and you can try
planning again from Home.

The [cookbook offered in My Meals](recipes-and-ingredients.md#add-recipes-from-the-cookbook)
also offers to plan this week when it has no menu and your recipes can fill a
day.

## Plan a week

To plan the current week, choose **Plan this week** on Home. The week appears in
place. If someone else in your household planned it first, Home shows their
menu. If it fails, Home says why and you can try again. When your recipes can't
fill the week, Home says what is missing and offers **Go to My Meals** in place
of **Plan this week**.

To plan this week or next week, open **Saved Menus**. What it offers depends
on your device's local date and on which weeks already have a menu:

| State                                                        | Saved Menus shows, top to bottom                                 |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| This week has a menu, next week does not, Monday to Friday   | The **This week** row. Next week is not offered yet              |
| This week has a menu, next week does not, Saturday or Sunday | The **Next week** card, then the **This week** row               |
| Both weeks have a menu                                       | The **Next week** card, then the **This week** row               |
| No menu this week or next, Monday to Friday                  | The **This week** card. Next week is not offered yet             |
| No menu this week or next, Saturday or Sunday                | The **Next week** card, then the **This week** row with **Plan** |
| No menu this week, but next week has one                     | The **This week** card, then the **Next week** row               |

- **Plan this week** or **Plan next week** creates the menu in place.
- If your household has no active recipes or menus yet, opening Saved Menus
  takes you to the [first-week steps on Home](#plan-your-first-week).
- Once next week is planned and this week has a menu, **Open** on the card takes
  you to its menu and **Shopping list** opens its shopping list directly.
- To replace the meals on a current or upcoming menu, open the week, open
  **More week actions**, and choose **Regenerate menu**. Comal asks you to
  confirm. A shopping list
  already started keeps its checkmarks and offers to
  [update](shopping-lists.md#update-a-list-after-the-menu-changes).

The planner fills every slot with a recipe tagged for its meal time and never
repeats a recipe within a day. It plans as few recipes outside their preferred
days as it can, then repeats recipes as little as it can, then uses as few
recipes from nearby weeks as it can, and picks at random among equally good
menus. Archived recipes are left out. Planning fails with a message naming the
meal times that lack enough recipes when the library cannot fill every slot
with a different recipe each day. Use **Go to My Meals** under the message to
open your recipe library.

## See today and this week

Home opens on **This week**, with today's meals in the selected day card.

- Choose a day in the date ribbon to see its date and meals. The meal time
  appears above each recipe name. Choose a meal to open its recipe.
- The rest of the week appears in one card below the selected day. Expand
  the **Past days** row at the end of the page to see earlier days. The row
  lists the dates it covers and remembers its state until you reload.
- **Shopping list** opens the week's [shopping list](shopping-lists.md).

When the current week has no menu, Home shows the week's days and offers
[**Plan this week**](#plan-a-week) and **Browse saved menus**. If Home can't
refresh, it offers **Try again** and holds back planning until it can. If you
also have no active recipes, Home opens the
[first-week steps](#plan-your-first-week) for a household with no saved menus or the
[cookbook](recipes-and-ingredients.md#add-recipes-from-the-cookbook) when
saved menus are available.

## Browse saved menus

**Saved Menus** shows the saved-week count, then this week and next week as
described in [Plan a week](#plan-a-week). A current menu has a **Current**
badge.

**Past weeks** run newest first. Each week belongs to the month of its Monday.
The newest month opens automatically, and older years have their own folds.
Menus after next week appear under **Later weeks**.

Choose a saved week to see its meals. On smaller screens, the current week
opens at today. Use the pinned date ribbon to jump to a day. The highlighted
date follows as you scroll, and **Shopping list** is in the bottom bar. On
wide screens the days are compact rows and the actions are next to the
heading. Choose a meal to open its recipe.

**Back to Saved Menus** and browser Back restore the list's scroll position and folds.
Opening Saved Menus from the header starts at the top. The folds stay as you
left them until you reload. On wide screens, **Past weeks** appears beside
this week and next week.

Menus show recipes as they are now. Editing a recipe changes it in every
menu, including past weeks.

## Edit a menu

Open a week from **Saved Menus**, then choose **Edit menu** on the week page.
You can edit past weeks. Changes save as you make them. Choose **Done** to
stop editing. Editing changes recipes in slots and never adds or removes
slots.

The **Editing** bar identifies the week you're editing. Choose **Change** on a
scheduled meal to open the picker. Search filters both lists by recipe name,
ignoring case and accents. Each section shows how many choices match.

- Under **Swap with another day**, choose **Swap** next to the recipe and day
  you want. Both recipes must fit the other slot’s meal time. Swaps are
  between different days and keep each recipe unique within a day.
- Under **Replace with a recipe**, choose **Use** next to an unused recipe
  that fits the slot. **I’m feeling lucky** jumps to a random replacement
  recipe so you can decide whether to use it. Preferred days do not limit
  either choice.

**Swap** and **Use** save immediately and close the picker. Choose **Close**
or press Escape to leave without making a change.

After a change saves, choose **Undo** to reverse it. If the previous recipe
is still scheduled in another slot after a replacement, the notification
confirms the change without offering Undo. Each new change replaces the
previous Undo option. Choosing **Done** closes the notification.

### When a save fails

Swaps and replacements save one at a time for each menu. If someone else changed
the menu first, the app reloads it and explains that the menu changed; make the
change again on the updated menu. If the menu or slot no longer exists, Comal
explains what happened and leaves edit mode. Undo also checks the slot's
current meal. If the slot has changed, Comal reloads the menu. If a previous
meal is archived or no longer fits, Comal explains why it can't undo the
change.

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
