import type { Ingredient } from "@api/types";

import type { IngredientPayload, MergeWarning } from "../types";
import { json, request, requestWithWarnings } from "./client";

export const ingredientsApi = {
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
};
