import { describe, expect, it } from "vitest";

import type { ShoppingList, ShoppingListItem } from "@api/types";

import fixtures from "../../../../docs/fixtures/shared-shopping-list.json";
import type { ShoppingListEvent } from "../../types";
import { applyItem, eventAction, isShoppingListEvent, newerList } from "./shoppingSync";

const list = fixtures.start.response.body.data as unknown as ShoppingList;
const events = fixtures.realtime.events as unknown as {
  list_changed: ShoppingListEvent;
  item_changed: Extract<ShoppingListEvent, { type: "item_changed" }>;
  menu_changed: ShoppingListEvent;
};
const menuId = list.menu_id;

describe("applyItem", () => {
  it("applies the next version of an item", () => {
    const next = applyItem(list, events.item_changed.item, 2)!;
    expect(next.version).toBe(2);
    expect(next.items.find((item) => item.id === events.item_changed.item.id)).toEqual(
      events.item_changed.item,
    );
    expect(next.items).toHaveLength(list.items.length);
  });

  it("needs a read after a missed version or for an unknown item", () => {
    expect(applyItem(list, events.item_changed.item, 3)).toBeUndefined();
    const unknown = { ...events.item_changed.item, id: "missing" } as ShoppingListItem;
    expect(applyItem(list, unknown, 2)).toBeUndefined();
  });
});

describe("eventAction", () => {
  it("applies item_changed at the next version", () => {
    const action = eventAction(list, events.item_changed);
    expect(action.type).toBe("apply");
  });

  it("ignores events this device already has", () => {
    expect(eventAction({ ...list, version: 2 }, events.item_changed)).toEqual({ type: "ignore" });
    expect(eventAction(list, events.list_changed)).toEqual({ type: "ignore" });
  });

  it("reads after a gap, a list change, or with no list", () => {
    expect(eventAction(list, { ...events.item_changed, version: 4 })).toEqual({ type: "read" });
    expect(eventAction(list, { ...events.list_changed, version: 2 } as ShoppingListEvent)).toEqual({
      type: "read",
    });
    expect(eventAction(null, events.item_changed)).toEqual({ type: "read" });
  });

  it("reports a menu change", () => {
    expect(eventAction(list, events.menu_changed)).toEqual({ type: "menu_changed" });
  });
});

describe("newerList", () => {
  it("keeps the newer version", () => {
    const newer = { ...list, version: 5 };
    expect(newerList(newer, list)).toBe(newer);
    expect(newerList(list, newer)).toBe(newer);
    expect(newerList(list, null)).toBeNull();
  });
});

describe("isShoppingListEvent", () => {
  it("accepts the documented events for this menu", () => {
    for (const event of Object.values(events))
      expect(isShoppingListEvent(event, menuId)).toBe(true);
  });

  it("rejects other menus and malformed messages", () => {
    expect(isShoppingListEvent(events.list_changed, "other")).toBe(false);
    expect(isShoppingListEvent({ type: "item_changed", menu_id: menuId, version: 2 }, menuId)).toBe(
      false,
    );
    expect(isShoppingListEvent({ type: "list_changed", menu_id: menuId }, menuId)).toBe(false);
    expect(isShoppingListEvent("list_changed", menuId)).toBe(false);
  });
});
