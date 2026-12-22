import type { Ingredient, IngredientBuying } from "@api/types";

import type { IngredientPayload } from "../types";
import { json, request } from "./client";

export const ingredientsApi = {
  getIngredients: (signal?: AbortSignal) => request<Ingredient[]>("/ingredients", { signal }),
  createIngredient: (ingredient: IngredientPayload) =>
    request<Ingredient>("/ingredients", json("POST", ingredient)),
  updateIngredient: (id: string, ingredient: IngredientPayload) =>
    request<Ingredient>(`/ingredients/${id}`, json("PATCH", ingredient)),
  deleteIngredient: (id: string) => request<void>(`/ingredients/${id}`, json("DELETE")),
  /** Saves the whole answer for how the household buys an ingredient. */
  saveBuying: (id: string, buying: IngredientBuying) =>
    request<Ingredient>(`/ingredients/${id}/buying`, json("PUT", buying)),
};
