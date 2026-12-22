# Shopping lists

[Project documentation](../../README.md)

Every menu has a shopping list. Before shopping starts, the list is a live
calculation that follows the menu and its recipes. **Start shopping** saves it,
and from then on every device sees the same saved items and checkmarks.

Open it with **Shopping list** on Home, on the **Next week** card in Saved
Menus, or on a week page. **Back to menus** returns to the screen you opened
it from. If you open the shopping list directly, the link goes to Saved Menus.

## Concepts

- **Live list:** the list before shopping starts, calculated from the menu,
  its recipes, and their ingredients each time it is shown.
- **Saved list:** the list after **Start shopping**, with fixed items and
  quantities and checkmarks shared by every device.

## Review the live list

The list shows one line per ingredient, grouped by shopping category. Each
recipe's quantities are scaled from its servings to the menu's people count and
added up across the week. The ingredient's
[buying fields](recipes-and-ingredients.md#buying-fields) decide the unit, and
ingredients marked to leave off shopping lists do not appear.

A line can carry notes:

- **≈** before the amount: the amount is rounded from a conversion and is
  approximate.
- **Also …, which couldn't be combined**: amounts in units the ingredient has
  no conversion for, followed by the buying field that would combine them,
  such as the weight of one piece.
- A line with nothing to buy shows the ingredient by name only.

The list warns when planned recipes have no ingredients, because the list is
incomplete without them.

**Adjust** changes the menu's people count and recalculates the list. The count
belongs to the menu, so it also applies to future visits.

Changes to the menu, its recipes, or their ingredients update the live list.
Selecting an ingredient name opens its preview, with the same **Recipes** and
**Buying** tabs as in My Ingredients. **Recipes** lists only the menu's recipes
that use it, each with its days (**Every day** when it is on all seven).

## Start shopping

**Start shopping** saves the current items, quantities, and people count as the
menu's shopping list. Opening the list on another device shows the same saved
list. When two devices start at the same time, both get the same list.

The saved list keeps its items and quantities when the menu or recipes change
later, and keeps an ingredient's line after the ingredient is renamed or
deleted. Selecting an ingredient name still shows the recipes in the menu as it
is now that use it.

## Update a list after the menu changes

When the menu, its recipes, their ingredients, or the people count change in a
way that would give a different list, the saved list says so and offers
**Update list**. Updating recalculates the items and keeps the checkmarks:

- An item still in the menu takes its new amount. A checked item whose amount
  to buy grew past what was bought is unchecked and notes the amount already
  bought.
- A checked item no longer in the menu stays, noted as no longer in the menu;
  an unchecked one is removed.
- New items are added unchecked.

Regenerating the menu or changing one of its meals keeps the saved list, which
then offers the update.

## Check items

Checking an item saves it for everyone. Checked items stay in place and show
struck through; the header counts how many are checked.

An item that is saving cannot be changed again until the save finishes; other
items stay available. When a check cannot be confirmed, for example offline,
the item shows a retry button that sends the same check again; sending a check
twice has the same effect as sending it once.

## Keep devices in sync

Checks and list updates from other devices appear right away while the list is
open. As a backup, the app checks for updates every minute while the list is
visible and whenever you return to it.

If the list cannot be reloaded, it keeps showing the last confirmed checks with
**Try again**.

## Related

- [How quantities are calculated](../reference/api.md#how-quantities-are-calculated)
- [Shared checklist API](../reference/api.md#shared-shopping-checklist) and [checklist events](../reference/api.md#checklist-events)
- [Shopping list tables](../reference/database.md#shopping-lists)
