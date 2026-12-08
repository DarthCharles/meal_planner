# Shopping lists

[Project documentation](../../README.md)

Every menu has a shopping list. Before shopping starts, the list is a live
calculation that follows the menu and its recipes. **Start shopping** saves it,
and from then on every device sees the same saved items and checkmarks.

Open it with **Shopping list** on Home or on a week in Saved Menus.

## Before shopping: the live list

The list shows one line per ingredient, grouped by shopping category. Each
recipe's quantities are scaled from its servings to the menu's people count and
added up across the week. The ingredient's
[buying preference](recipes-and-ingredients.md#buying-preference) decides the
unit. An ingredient whose amounts cannot be combined appears by name only.

The list warns when planned recipes have no ingredients, because the list is
incomplete without them.

**Adjust** changes the menu's people count and recalculates the list. The count
belongs to the menu, so it also applies to future visits.

Changes to the menu, its recipes, or their ingredients update the live list.

[How quantities are calculated](../api.md#how-quantities-are-calculated)

## Start shopping

**Start shopping** saves the current items, quantities, and people count as the
menu's shopping list. Opening the list on another device shows the same saved
list. When two devices start at the same time, both get the same list.

The saved list keeps its items and quantities when the menu or recipes change
later, and keeps an ingredient's line after the ingredient is renamed or
deleted. Selecting an ingredient name still shows the recipes in the menu as it
is now that use it.

Regenerating the menu deletes its saved list and checkmarks. A device showing
that list reports that the menu is no longer available.

## Check items

Checking an item saves it for everyone. Checked items stay in place and show
struck through; the header counts how many are checked.

An item that is saving cannot be changed again until the save finishes; other
items stay available. When a check cannot be saved, for example offline, the
item shows a retry button. Retrying first reloads the list, in case the check
had been saved after all.

## Stay in sync

An open list updates when another device checks an item or starts shopping.
It also reloads when the device reconnects or the app returns to the
foreground, and every 30 seconds while the list is visible.
**Sync checks** reloads it on demand.

If the list cannot be reloaded, it keeps showing the last confirmed checks with
**Try again**.

[Shared checklist API](../api.md#shared-shopping-checklist) ·
[Checklist events](../api.md#checklist-events)
