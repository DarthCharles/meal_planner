import type { QueryClient } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Ingredient, IngredientBuying, Meal } from "@api/types";

import { catalogsApi, ingredientsApi } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { IngredientPayload } from "../../types";
import { updateCachedMenus } from "../menu/queries";

export function useShoppingCategories() {
  return useQuery({
    queryKey: queryKeys.shoppingCategories,
    queryFn: ({ signal }) => catalogsApi.getShoppingCategories(signal),
    staleTime: Infinity,
  });
}

/** Recipe rows carry their ingredient's names and, in packages, its package name. */
function withIngredient(meal: Meal, ingredient: Ingredient): Meal {
  return {
    ...meal,
    ingredients: meal.ingredients.map((row) =>
      row.ingredient_id === ingredient.id
        ? {
            ...row,
            name_es: ingredient.name_es,
            name_en: ingredient.name_en,
            package_name: row.unit === "package" ? ingredient.buying.package_name : null,
          }
        : row,
    ),
  };
}

function invalidateShopping(client: QueryClient) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.shoppingPreviews }),
    client.invalidateQueries({ queryKey: queryKeys.shoppingLists }),
  ]);
}

/**
 * Puts a saved ingredient in every cached copy of it, then reads again what the
 * API derives from it.
 */
async function storeIngredient(client: QueryClient, ingredient: Ingredient) {
  await Promise.all(
    [queryKeys.ingredients, queryKeys.meals, queryKeys.mealDetails].map((queryKey) =>
      client.cancelQueries({ queryKey }),
    ),
  );
  client.setQueryData<Ingredient[]>(queryKeys.ingredients, (cached) => {
    if (!cached) return cached;
    return cached.some((item) => item.id === ingredient.id)
      ? cached.map((item) => (item.id === ingredient.id ? ingredient : item))
      : [...cached, ingredient];
  });
  const update = (meal: Meal) => withIngredient(meal, ingredient);
  client.setQueriesData<Meal[]>({ queryKey: queryKeys.meals }, (meals) => meals?.map(update));
  client.setQueriesData<Meal>({ queryKey: queryKeys.mealDetails }, (meal) => meal && update(meal));
  await updateCachedMenus(client, (menu) => ({
    ...menu,
    days: menu.days.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => ({ ...slot, meal: update(slot.meal) })),
    })),
  }));
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.ingredients }),
    client.invalidateQueries({ queryKey: queryKeys.meals }),
    client.invalidateQueries({ queryKey: queryKeys.mealDetails }),
    client.invalidateQueries({ queryKey: queryKeys.menus }),
    invalidateShopping(client),
  ]);
}

// A refused write means the cached ingredients may be out of date. The mutation's
// error keeps the refusal's code, fields, and details.

/** Adds one of the household's own ingredients, or changes it when `id` is given. */
export function useSaveIngredient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: IngredientPayload }) =>
      id === undefined
        ? ingredientsApi.createIngredient(values)
        : ingredientsApi.updateIngredient(id, values),
    onSuccess: (ingredient) => storeIngredient(client, ingredient),
    onError: () => client.invalidateQueries({ queryKey: queryKeys.ingredients }),
  });
}

/** Saves how the household buys an ingredient. */
export function useSaveBuying(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (buying: IngredientBuying) => ingredientsApi.saveBuying(id, buying),
    onSuccess: (ingredient) => storeIngredient(client, ingredient),
    onError: () => client.invalidateQueries({ queryKey: queryKeys.ingredients }),
  });
}

export function useDeleteIngredient(onDeleted?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ingredientsApi.deleteIngredient,
    onSuccess: async (_, id) => {
      // Leave a live editor before removing the entry that supplies its draft.
      onDeleted?.();
      await client.cancelQueries({ queryKey: queryKeys.ingredients });
      client.setQueryData<Ingredient[]>(queryKeys.ingredients, (cached) =>
        cached?.filter((ingredient) => ingredient.id !== id),
      );
      await invalidateShopping(client);
    },
    onError: () => client.invalidateQueries({ queryKey: queryKeys.ingredients }),
  });
}
