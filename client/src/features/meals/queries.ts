import { useState } from "react";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Home, Meal, Menu } from "@api/types";

import { catalogsApi, ingredientsApi, isApiError, mealsApi } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { MealPayload } from "../../types";
import { updateCachedMenus } from "../menu/queries";

export function useMeals({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.meals,
    queryFn: ({ signal }) => mealsApi.getMeals(signal),
    enabled,
  });
}

export function useArchivedMeals({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.archivedMeals,
    queryFn: ({ signal }) => mealsApi.getArchivedMeals(signal),
    enabled,
  });
}

function mealDetails(id: string) {
  return queryOptions({
    queryKey: queryKeys.meal(id),
    queryFn: ({ signal }) => mealsApi.getMeal(id, signal),
  });
}

export function useMeal(id: string, { enabled = true } = {}) {
  return useQuery({ ...mealDetails(id), enabled: enabled && !!id });
}

export function useMealPreview(id: string) {
  const client = useQueryClient();
  const { data: activeMeals } = useMeals({ enabled: false });
  const { data: archivedMeals } = useArchivedMeals({ enabled: false });
  return useQuery({
    ...mealDetails(id),
    placeholderData: () => {
      const listed =
        activeMeals?.find((meal) => meal.id === id) ??
        archivedMeals?.find((meal) => meal.id === id);
      if (listed) return listed;

      const menus = [
        ...client
          .getQueriesData<Home>({ queryKey: queryKeys.homeEntries })
          .map(([, home]) => home?.current_menu),
        ...client.getQueriesData<Menu>({ queryKey: queryKeys.menuDetails }).map(([, menu]) => menu),
      ];
      for (const menu of menus) {
        for (const day of menu?.days ?? []) {
          const slot = day.slots.find(({ meal }) => meal.id === id);
          if (slot) return slot.meal;
        }
      }
    },
  });
}

export function useMealForEditing(id: string, enabled: boolean) {
  const [draftInitialized, setDraftInitialized] = useState(false);
  const { data, error, fetchStatus, isFetchedAfterMount, isSuccess, refetch } = useQuery({
    ...mealDetails(id),
    enabled,
    refetchOnMount: "always",
  });
  const ready = draftInitialized || (isFetchedAfterMount && isSuccess && fetchStatus === "idle");
  if (enabled && ready && !draftInitialized) setDraftInitialized(true);

  // Once the form can initialize, keep it mounted through background refreshes.
  const isPending = enabled && !ready && (fetchStatus !== "idle" || !error);
  return { data: ready ? data : undefined, error: isPending ? null : error, isPending, refetch };
}

export function useMealTypes() {
  return useQuery({
    queryKey: queryKeys.mealTypes,
    queryFn: ({ signal }) => catalogsApi.getMealTypes(signal),
    staleTime: Infinity,
  });
}

export function useUnits({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.units,
    queryFn: ({ signal }) => catalogsApi.getUnits(signal),
    enabled,
    staleTime: Infinity,
  });
}

export function useIngredients({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.ingredients,
    queryFn: ({ signal }) => ingredientsApi.getIngredients(signal),
    enabled,
    staleTime: 5 * 60_000,
    // How an ingredient is bought may have been answered in another tab meanwhile.
    refetchOnWindowFocus: "always",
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
  const client = useQueryClient();
  const syncSavedMeal = useSyncSavedMeal();
  return useMutation({
    mutationFn: ({ id, meal }: { id?: string; meal: MealPayload }) =>
      id ? mealsApi.updateMeal(id, meal) : mealsApi.createMeal(meal),
    onSuccess: ({ data }) => syncSavedMeal(data),
    onError: (error) => {
      // The cached ingredients offer `package` for one the household no longer buys that way.
      const stale =
        isApiError(error, "validation_failed") &&
        Object.values(error.fields)
          .flat()
          .some(({ code }) => code === "package_size_unknown");
      if (stale) return client.invalidateQueries({ queryKey: queryKeys.ingredients });
    },
  });
}
