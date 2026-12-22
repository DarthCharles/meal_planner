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

The list shows one line per ingredient with one amount, grouped by shopping
category and sorted by name in the chosen language. Each recipe's quantities are
scaled from its servings to the menu's people count and added up across the
week. Ingredients marked to leave off shopping lists do not appear.

The amount follows
[how you buy the ingredient](recipes-and-ingredients.md#buying-fields):

| How you buy it | The line shows |
| --- | --- |
| By the piece | Whole pieces, such as **6 pieces** |
| By weight | Grams or kilos, such as **1 kg** |
| In a package | Whole packages, such as **1 bag** or **2 bottles** |
| Not answered | The recipes' own measure, such as **2 cups** or **⅓ cup** |

The brand, when you have saved one, appears under the amount.

**≈** before an amount means typical cup or piece weights were used to add it
up, so it may be a little off. The list explains the symbol once when any line
has it.

The list warns when planned recipes have no ingredients, because the list is
incomplete without them.

**Adjust** changes the menu's people count and recalculates the list. The count
belongs to the menu, so it also applies to future visits.

Changes to the menu, its recipes, or how you buy an ingredient update the live
list. Selecting an ingredient name shows the menu's recipes that use it, each
with its days (**Every day** when it is on all seven). An ingredient your
household added also offers **Edit ingredient**. The shopping list never asks
how you buy something; answer that under My Ingredients.

## Start shopping

**Start shopping** saves the current items, quantities, and people count as the
menu's shopping list. Opening the list on another device shows the same saved
list. When two devices start at the same time, both get the same list.

The saved list keeps its items and quantities when the menu or recipes change,
or how you buy an ingredient changes. An ingredient's name and category are not
saved with it, so renaming or moving one shows on the list right away, and
deleting an ingredient removes its line. Selecting an ingredient name shows the
recipes in the menu as it is now that use it.

## Update a list after the menu changes

When the menu, its recipes, how you buy an ingredient, or the people count
change in a way that would give a different list, the saved list says that
something changed and offers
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
