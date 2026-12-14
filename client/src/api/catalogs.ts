import type { MealTypeCatalog, ShoppingCategoryCatalog, UnitCatalog } from "@api/types";

import { request } from "./client";

export const catalogsApi = {
  getUnits: (signal?: AbortSignal) => request<UnitCatalog[]>("/units", { signal }),
  getMealTypes: (signal?: AbortSignal) => request<MealTypeCatalog[]>("/meal_types", { signal }),
  getShoppingCategories: (signal?: AbortSignal) =>
    request<ShoppingCategoryCatalog[]>("/shopping_categories", { signal }),
};
