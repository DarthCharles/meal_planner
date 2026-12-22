import type { ShoppingList, ShoppingListItemCheck, ShoppingListPreview } from "@api/types";

import { type Envelope, json, parse, request, send } from "./client";
import { SessionClosedError } from "./errors";
import { isSessionClosed } from "./session";

export type ShoppingListRead =
  { notModified: true } | { notModified: false; list: ShoppingList | null };

/** The list's `ETag`: its version, marked when the list is stale. */
export function shoppingListEtag(list: Pick<ShoppingList, "version" | "stale">) {
  return `"${list.version}${list.stale ? "-stale" : ""}"`;
}

const shoppingListPath = (menuId: string) => `/menus/${menuId}/shopping_list`;

export const shoppingListApi = {
  getShoppingPreview: (menuId: string, signal?: AbortSignal) =>
    request<ShoppingListPreview>(`/menus/${menuId}/shopping_preview`, { signal }),
  async getShoppingList(
    menuId: string,
    cached: Pick<ShoppingList, "version" | "stale"> | null | undefined,
    signal?: AbortSignal,
  ): Promise<ShoppingListRead> {
    const response = await send(shoppingListPath(menuId), {
      signal,
      cache: "no-store",
      headers: cached ? { "If-None-Match": shoppingListEtag(cached) } : {},
    });
    if (response.status === 304) {
      if (isSessionClosed()) throw new SessionClosedError();
      return { notModified: true };
    }
    const body = await parse<Envelope<ShoppingList | null>>(response);
    return { notModified: false, list: body.data };
  },
  startShopping: (menuId: string) => request<ShoppingList>(shoppingListPath(menuId), json("POST")),
  refreshShoppingList: (menuId: string) =>
    request<ShoppingList>(`${shoppingListPath(menuId)}/refresh`, json("POST")),
  checkShoppingItem: (menuId: string, itemId: string, checked: boolean) =>
    request<ShoppingListItemCheck>(
      `${shoppingListPath(menuId)}/items/${itemId}`,
      json("PATCH", { checked }),
    ),
};
