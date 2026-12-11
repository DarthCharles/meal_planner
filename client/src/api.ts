import type {
  ApplicationError,
  Home,
  Ingredient,
  Meal,
  MealTypeCatalog,
  Menu,
  MenuSummary,
  Settings,
  ShoppingCategoryCatalog,
  ShoppingList,
  ShoppingListItemCheck,
  ShoppingListPreview,
  SlotOptions,
  UnitCatalog,
} from "@api/types";

import type {
  IngredientPayload,
  MealPayload,
  MergeWarning,
  RecipeWarning,
  ReplacePayload,
  SettingsPayload,
  SwapPayload,
} from "./types";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

export type FieldErrors = NonNullable<ApplicationError["fields"]>;
export type FieldError = FieldErrors[string][number];

/** A response with an `error` body, or a status without one (`code` is then `unknown`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: FieldErrors = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** The request never reached the API or its response never arrived. */
export class NetworkError extends Error {
  constructor() {
    super("network_error");
    this.name = "NetworkError";
  }
}

export function isApiError(error: unknown, ...codes: string[]): error is ApiError {
  return error instanceof ApiError && (!codes.length || codes.includes(error.code));
}

type Envelope<T> = { data: T };
export type Saved<T, W> = { data: T; warnings: W[] };

async function send(path: string, options?: RequestInit) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  }).catch((error: unknown) => {
    if (options?.signal?.aborted) throw error;
    throw new NetworkError();
  });
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => undefined);
  if (!response.ok) {
    const error: Partial<ApplicationError> | undefined = body?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === "string" ? error.code : "unknown",
      error?.fields ?? {},
      error?.details ?? {},
    );
  }
  return body as T;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const body = await parse<Envelope<T> | undefined>(await send(path, options));
  return body?.data as T;
}

async function requestWithWarnings<T, W>(path: string, options: RequestInit) {
  const body = await parse<Saved<T, W>>(await send(path, options));
  return { data: body.data, warnings: body.warnings ?? [] };
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export type ShoppingListRead =
  { notModified: true } | { notModified: false; list: ShoppingList | null };

/** The list's `ETag`: its version, marked when the list is stale. */
export function shoppingListEtag(list: Pick<ShoppingList, "version" | "stale">) {
  return `"${list.version}${list.stale ? "-stale" : ""}"`;
}

const shoppingListPath = (menuId: string) => `/menus/${menuId}/shopping_list`;

export const api = {
  getUnits: (signal?: AbortSignal) => request<UnitCatalog[]>("/units", { signal }),
  getMealTypes: (signal?: AbortSignal) => request<MealTypeCatalog[]>("/meal_types", { signal }),
  getShoppingCategories: (signal?: AbortSignal) =>
    request<ShoppingCategoryCatalog[]>("/shopping_categories", { signal }),

  getMeals: (signal?: AbortSignal) => request<Meal[]>("/meals", { signal }),
  getArchivedMeals: (signal?: AbortSignal) => request<Meal[]>("/meals?archived=true", { signal }),
  getMeal: (id: string, signal?: AbortSignal) => request<Meal>(`/meals/${id}`, { signal }),
  createMeal: (meal: MealPayload) =>
    requestWithWarnings<Meal, RecipeWarning>("/meals", json("POST", meal)),
  updateMeal: (id: string, meal: MealPayload) =>
    requestWithWarnings<Meal, RecipeWarning>(`/meals/${id}`, json("PUT", meal)),

  getIngredients: (signal?: AbortSignal) => request<Ingredient[]>("/ingredients", { signal }),
  createIngredient: (ingredient: IngredientPayload) =>
    request<Ingredient>("/ingredients", json("POST", ingredient)),
  updateIngredient: (id: string, ingredient: IngredientPayload) =>
    request<Ingredient>(`/ingredients/${id}`, json("PATCH", ingredient)),
  deleteIngredient: (id: string) => request<void>(`/ingredients/${id}`, json("DELETE")),
  mergeIngredient: (id: string, intoId: string) =>
    requestWithWarnings<Ingredient, MergeWarning>(
      `/ingredients/${id}/merge`,
      json("POST", { into_id: intoId }),
    ),

  getSettings: (signal?: AbortSignal) => request<Settings>("/settings", { signal }),
  updateSettings: (settings: SettingsPayload) =>
    request<Settings>("/settings", json("PATCH", settings)),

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

  getShoppingPreview: (menuId: string, signal?: AbortSignal) =>
    request<ShoppingListPreview>(`/menus/${menuId}/shopping_preview`, { signal }),
  async getShoppingList(
    menuId: string,
    cached: ShoppingList | null | undefined,
    signal?: AbortSignal,
  ): Promise<ShoppingListRead> {
    const response = await send(shoppingListPath(menuId), {
      signal,
      cache: "no-store",
      headers: cached ? { "If-None-Match": shoppingListEtag(cached) } : {},
    });
    if (response.status === 304) return { notModified: true };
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
