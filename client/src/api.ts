import type { Locale } from "./i18n";
import { getLocale, t } from "./i18n";
import type {
  IngredientCatalogEntry,
  IngredientPayload,
  IngredientShoppingProfile,
  IngredientShoppingProfilePayload,
  Meal,
  MealAssignmentChanges,
  MealAssignmentEntry,
  MealPayload,
  MealTypeOption,
  MeasurementReference,
  Menu,
  MenuHome,
  MenuSummary,
  ReplacementCandidate,
  SharedShoppingList,
  ShoppingCategory,
  ShoppingCheckPayload,
  ShoppingList,
  UnitOption,
} from "./types";

function errorFieldLabel(field: string) {
  if (field.startsWith("references")) return t("measurements.title");
  switch (field) {
    case "mode":
    case "shopping_unit":
      return t("ingredients.shopping.title");
    case "piece_weight":
      return t("ingredients.shopping.piece_weight");
    case "package_quantity":
      return t("recipe.contents");
    case "package_unit":
      return t("recipe.contents_unit");
    case "reference_quantity":
    case "kind":
    case "source":
    case "approximate":
      return t("measurements.title");
    case "servings":
      return t("recipe.servings");
    case "people_count":
      return t("shopping_list.people_label");
    case "shopping_category":
      return t("ingredients.form.shopping_category");
    case "name":
      return t("api.field_name");
    case "description":
      return t("api.field_description");
    case "ingredients":
      return t("api.field_ingredients");
    case "preferred_days":
      return t("api.field_preferred_days");
    case "quantity":
      return t("api.field_quantity");
    case "unit":
      return t("api.field_unit");
    default:
      return field;
  }
}

export const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": getLocale(),
      ...options?.headers,
    },
  }).catch((error: unknown) => {
    if (options?.signal?.aborted) throw error;
    throw new Error(t("api.network_error"));
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof body?.errors === "string"
        ? body.errors
        : body?.errors && typeof body.errors === "object"
          ? Object.entries(body.errors)
              .map(
                ([field, messages]) =>
                  `${errorFieldLabel(field)}: ${Array.isArray(messages) ? messages.join(", ") : messages}`,
              )
              .join(". ")
          : t("api.generic_error"),
      response.status,
      typeof body?.code === "string" ? body.code : undefined,
    );
  }
  return body?.data as T;
}

function sharedShoppingPath(menuId: number) {
  return `/menus/${menuId}/shared_shopping_list`;
}

export const api = {
  updateMealAssignments: (id: number, assignments: MealAssignmentChanges, locale: Locale) =>
    request<Menu>(`/menus/${id}/meal_assignments`, {
      method: "PATCH",
      headers: { "Accept-Language": locale },
      body: JSON.stringify({ assignments }),
    }),
  getReplacementCandidates: (
    id: number,
    assignmentId: number,
    locale: Locale,
    signal: AbortSignal,
  ) =>
    request<ReplacementCandidate[]>(
      `/menus/${id}/meal_assignments/${assignmentId}/replacement_candidates`,
      { headers: { "Accept-Language": locale }, signal },
    ),
  replaceWithUnusedMeal: (
    id: number,
    { assignment_id, expected_meal_id, meal_id }: MealAssignmentEntry,
    locale: Locale,
  ) =>
    request<Menu>(`/menus/${id}/meal_assignments/${assignment_id}/replace_with_unused_meal`, {
      method: "POST",
      headers: { "Accept-Language": locale },
      body: JSON.stringify({ expected_meal_id, meal_id }),
    }),
  updateMenuPeople: (id: number, people_count: number) =>
    request<Menu>(`/menus/${id}`, { method: "PATCH", body: JSON.stringify({ people_count }) }),
  getShoppingCategories: (signal?: AbortSignal) =>
    request<ShoppingCategory[]>("/shopping_categories", { signal }),
  getShoppingList: (id: number, signal?: AbortSignal) =>
    request<ShoppingList>(`/menus/${id}/shopping_list`, { signal }),
  async getSharedShoppingList(menuId: number, signal: AbortSignal) {
    const list = await request<SharedShoppingList | null | undefined>(sharedShoppingPath(menuId), {
      signal,
      cache: "no-store",
    });
    if (list === null || list?.menu_id === menuId) return list;
    throw new Error(t("shopping_list.invalid_response"));
  },
  async startShopping(menuId: number) {
    await request<unknown>(sharedShoppingPath(menuId), { method: "POST" });
  },
  async updateShoppingCheck(menuId: number, itemId: number, payload: ShoppingCheckPayload) {
    await request<unknown>(`${sharedShoppingPath(menuId)}/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  getMenuHome: (date: string, locale: Locale, signal: AbortSignal) =>
    request<MenuHome>(`/menus/home?date=${encodeURIComponent(date)}`, {
      signal,
      headers: { "Accept-Language": locale },
    }),
  getMenuSummaries: (signal: AbortSignal) => request<MenuSummary[]>("/menus/summaries", { signal }),
  getMenu: (id: number, locale: Locale, signal: AbortSignal) =>
    request<Menu>(`/menus/${id}`, { signal, headers: { "Accept-Language": locale } }),
  getMeals: (signal?: AbortSignal) => request<Meal[]>("/meals", { signal }),
  getMeal: (id: number, signal?: AbortSignal) => request<Meal>(`/meals/${id}`, { signal }),
  getMealTypes: (signal?: AbortSignal) => request<MealTypeOption[]>("/meal_types", { signal }),
  getUnits: (signal?: AbortSignal) => request<UnitOption[]>("/units", { signal }),
  getIngredients: (signal?: AbortSignal) =>
    request<IngredientCatalogEntry[]>("/ingredients", { signal }),
  getIngredientShoppingProfile: (id: number, signal?: AbortSignal, locale: Locale = getLocale()) =>
    request<IngredientShoppingProfile | null>(`/ingredients/${id}/shopping_profile`, {
      signal,
      headers: { "Accept-Language": locale },
    }),
  saveIngredientShoppingProfile: (id: number, profile: IngredientShoppingProfilePayload) =>
    request<IngredientShoppingProfile>(`/ingredients/${id}/shopping_profile`, {
      method: "PUT",
      body: JSON.stringify(profile),
    }),
  clearIngredientShoppingProfile: (id: number) =>
    request<boolean>(`/ingredients/${id}/shopping_profile`, { method: "DELETE" }),
  getIngredientMeasurementReferences: (id: number, signal?: AbortSignal) =>
    request<MeasurementReference[]>(`/ingredients/${id}/measurement_references`, { signal }),
  saveIngredientMeasurementReferences: (id: number, references: MeasurementReference[]) =>
    request<MeasurementReference[]>(`/ingredients/${id}/measurement_references`, {
      method: "PUT",
      body: JSON.stringify({ references }),
    }),
  createIngredient: (ingredient: IngredientPayload) =>
    request<IngredientCatalogEntry>("/ingredients", {
      method: "POST",
      body: JSON.stringify(ingredient),
    }),
  updateIngredient: (id: number, ingredient: IngredientPayload) =>
    request<IngredientCatalogEntry>(`/ingredients/${id}`, {
      method: "PUT",
      body: JSON.stringify(ingredient),
    }),
  deleteIngredient: (id: number) => request<boolean>(`/ingredients/${id}`, { method: "DELETE" }),
  generateMenu: () =>
    request<Menu>("/menus/generate", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  createMeal: (meal: MealPayload) =>
    request<Meal>("/meals", { method: "POST", body: JSON.stringify(meal) }),
  updateMeal: (id: number, meal: MealPayload) =>
    request<Meal>(`/meals/${id}`, {
      method: "PUT",
      body: JSON.stringify(meal),
    }),
};
