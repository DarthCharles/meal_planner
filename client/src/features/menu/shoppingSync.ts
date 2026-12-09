import type { ShoppingList, ShoppingListItem } from "@api/types";

import type { ShoppingListEvent } from "../../types";

/**
 * Applies one item at `version`. Returns the updated list, or `undefined` when the
 * list missed a change in between (or lacks the item) and must be read again.
 */
export function applyItem(
  list: ShoppingList,
  item: ShoppingListItem,
  version: number,
): ShoppingList | undefined {
  if (version !== list.version + 1 || !list.items.some((entry) => entry.id === item.id)) return;
  return {
    ...list,
    version,
    items: list.items.map((entry) => (entry.id === item.id ? item : entry)),
  };
}

/** A read never replaces a list with an older version than the one already shown. */
export function newerList(cached: ShoppingList | null | undefined, received: ShoppingList | null) {
  return cached && received && received.version < cached.version ? cached : received;
}

export type EventAction =
  | { type: "ignore" }
  | { type: "read" }
  | { type: "apply"; list: ShoppingList }
  | { type: "menu_changed" };

/** What a checklist event means for the list this device holds. */
export function eventAction(
  list: ShoppingList | null | undefined,
  event: ShoppingListEvent,
): EventAction {
  if (event.type === "menu_changed") return { type: "menu_changed" };
  if (list && event.version <= list.version) return { type: "ignore" };
  if (event.type === "item_changed" && list) {
    const next = applyItem(list, event.item, event.version);
    if (next) return { type: "apply", list: next };
  }
  return { type: "read" };
}

export function isShoppingListEvent(
  message: unknown,
  menuId: string,
): message is ShoppingListEvent {
  if (typeof message !== "object" || message === null) return false;
  const event = message as Partial<ShoppingListEvent>;
  if (event.menu_id !== menuId) return false;
  if (event.type === "menu_changed") return true;
  if (typeof (event as { version?: unknown }).version !== "number") return false;
  return (
    event.type === "list_changed" ||
    (event.type === "item_changed" && typeof (event as { item?: unknown }).item === "object")
  );
}
