import type { Meal } from "@api/types";

import type { MealPayload, RecipeWarning } from "../types";
import { json, request, requestWithWarnings } from "./client";

export const mealsApi = {
  getMeals: (signal?: AbortSignal) => request<Meal[]>("/meals", { signal }),
  getArchivedMeals: (signal?: AbortSignal) => request<Meal[]>("/meals?archived=true", { signal }),
  getMeal: (id: string, signal?: AbortSignal) => request<Meal>(`/meals/${id}`, { signal }),
  createMeal: (meal: MealPayload) =>
    requestWithWarnings<Meal, RecipeWarning>("/meals", json("POST", meal)),
  updateMeal: (id: string, meal: MealPayload) =>
    requestWithWarnings<Meal, RecipeWarning>(`/meals/${id}`, json("PUT", meal)),
};
