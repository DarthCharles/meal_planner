import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Home, Meal } from "@api/types";

import { api } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { MealPayload } from "../../types";
import { updateCachedMenus } from "../menu/queries";

export function useMeals({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.meals,
    queryFn: ({ signal }) => api.getMeals(signal),
    enabled,
  });
}

export function useArchivedMeals() {
  return useQuery({
    queryKey: queryKeys.archivedMeals,
    queryFn: ({ signal }) => api.getArchivedMeals(signal),
  });
}

export function useMeal(id: string, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.meal(id),
    queryFn: ({ signal }) => api.getMeal(id, signal),
    enabled: enabled && !!id,
  });
}

export function useMealTypes() {
  return useQuery({
    queryKey: queryKeys.mealTypes,
    queryFn: ({ signal }) => api.getMealTypes(signal),
    staleTime: Infinity,
  });
}

export function useUnits({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.units,
    queryFn: ({ signal }) => api.getUnits(signal),
    enabled,
    staleTime: Infinity,
  });
}

export function useIngredients({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.ingredients,
    queryFn: ({ signal }) => api.getIngredients(signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}

function byName(left: { name: string }, right: { name: string }) {
  return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
}

function useSyncSavedMeal() {
  const client = useQueryClient();
  return async (meal: Meal) => {
    const listKey = meal.archived_at ? queryKeys.archivedMeals : queryKeys.meals;
    await Promise.all([
      client.cancelQueries({ queryKey: listKey, exact: true }),
      client.cancelQueries({ queryKey: queryKeys.mealDetails }),
    ]);
    client.setQueryData<Meal[]>(
      listKey,
      (meals) => meals && [...meals.filter((item) => item.id !== meal.id), meal].sort(byName),
    );
    client.setQueryData(queryKeys.meal(meal.id), meal);
    await updateCachedMenus(client, (menu) => ({
      ...menu,
      days: menu.days.map((day) => ({
        ...day,
        slots: day.slots.map((slot) => (slot.meal.id === meal.id ? { ...slot, meal } : slot)),
      })),
    }));
    client.setQueriesData<Home>({ queryKey: queryKeys.homeEntries }, (home) =>
      home && !home.has_meals && !meal.archived_at ? { ...home, has_meals: true } : home,
    );
    // Saving can create ingredients and changes which meals use them; it can also
    // change the slot flags of menus and every shopping list that includes the meal.
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.ingredients }),
      client.invalidateQueries({ queryKey: queryKeys.menus }),
      client.invalidateQueries({ queryKey: queryKeys.allSlotOptions }),
      client.invalidateQueries({ queryKey: queryKeys.shoppingPreviews }),
      client.invalidateQueries({ queryKey: queryKeys.shoppingLists }),
    ]);
    // A mutation response cannot reconstruct a list that has never loaded.
    if (!client.getQueryData(listKey)) {
      await client.invalidateQueries({ queryKey: listKey, exact: true });
    }
  };
}

export function useSaveMeal() {
  const syncSavedMeal = useSyncSavedMeal();
  return useMutation({
    mutationFn: ({ id, meal }: { id?: string; meal: MealPayload }) =>
      id ? api.updateMeal(id, meal) : api.createMeal(meal),
    onSuccess: ({ data }) => syncSavedMeal(data),
  });
}
