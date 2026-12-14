import type { Home, Menu, MenuSummary, SlotOptions } from "@api/types";

import type { ReplacePayload, SwapPayload } from "../types";
import { json, request } from "./client";

export const menusApi = {
  getHome: (date: string, signal?: AbortSignal) =>
    request<Home>(`/home?date=${encodeURIComponent(date)}`, { signal }),
  getMenus: (signal?: AbortSignal) => request<MenuSummary[]>("/menus", { signal }),
  getMenu: (id: string, signal?: AbortSignal) => request<Menu>(`/menus/${id}`, { signal }),
  createMenu: (weekStart: string) =>
    request<Menu>("/menus", json("POST", { week_start: weekStart })),
  regenerateMenu: (id: string, date: string) =>
    request<Menu>(`/menus/${id}/regenerate`, json("POST", { date })),
  updateMenuPeople: (id: string, peopleCount: number) =>
    request<Menu>(`/menus/${id}`, json("PATCH", { people_count: peopleCount })),

  getSlotOptions: (menuId: string, slotId: string, signal?: AbortSignal) =>
    request<SlotOptions>(`/menus/${menuId}/slots/${slotId}/options`, { signal }),
  replaceSlotMeal: (menuId: string, slotId: string, payload: ReplacePayload) =>
    request<Menu>(`/menus/${menuId}/slots/${slotId}`, json("PATCH", payload)),
  swapSlots: (menuId: string, payload: SwapPayload) =>
    request<Menu>(`/menus/${menuId}/swaps`, json("POST", payload)),
};
