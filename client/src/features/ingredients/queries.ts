import type { QueryClient } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Ingredient, Meal } from "@api/types";

import { catalogsApi, ingredientsApi, type Saved } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { IngredientPayload, MergeWarning } from "../../types";
import { updateCachedMenus } from "../menu/queries";

export function useShoppingCategories() {
  return useQuery({
    queryKey: queryKeys.shoppingCategories,
    queryFn: ({ signal }) => catalogsApi.getShoppingCategories(signal),
    staleTime: Infinity,
  });
}

function byName(left: { name: string }, right: { name: string }) {
  return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
}

/**
 * Data that depends on an ingredient's name, package name, and buying fields:
 * recipe rows in meals and menus, and every shopping list.
 */
async function invalidateIngredientUses(client: QueryClient) {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.meals }),
    client.invalidateQueries({ queryKey: queryKeys.mealDetails }),
    client.invalidateQueries({ queryKey: queryKeys.menus }),
    client.invalidateQueries({ queryKey: queryKeys.shoppingPreviews }),
    client.invalidateQueries({ queryKey: queryKeys.shoppingLists }),
  ]);
}

export function useSaveIngredient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: IngredientPayload }) =>
      id === undefined
        ? ingredientsApi.createIngredient(values)
        : ingredientsApi.updateIngredient(id, values),
    onSuccess: async (ingredient) => {
      await Promise.all([
        client.cancelQueries({ queryKey: queryKeys.ingredients }),
        client.cancelQueries({ queryKey: queryKeys.meals }),
        client.cancelQueries({ queryKey: queryKeys.mealDetails }),
      ]);
      client.setQueryData<Ingredient[]>(
        queryKeys.ingredients,
        (catalog) =>
          catalog &&
          [...catalog.filter((item) => item.id !== ingredient.id), ingredient].sort(byName),
      );
      const rename = (meal: Meal): Meal => ({
        ...meal,
        ingredients: meal.ingredients.map((row) =>
          row.ingredient_id === ingredient.id ? { ...row, name: ingredient.name } : row,
        ),
      });
      client.setQueryData<Meal[]>(queryKeys.meals, (meals) => meals?.map(rename));
      client.setQueriesData<Meal>(
        { queryKey: queryKeys.mealDetails },
        (meal) => meal && rename(meal),
      );
      await updateCachedMenus(client, (menu) => ({
        ...menu,
        days: menu.days.map((day) => ({
          ...day,
          slots: day.slots.map((slot) => ({ ...slot, meal: rename(slot.meal) })),
        })),
      }));
      await invalidateIngredientUses(client);
    },
  });
}

export function useDeleteIngredient(onDeleted?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ingredientsApi.deleteIngredient,
    onSuccess: async (_, id) => {
      // Leave a live editor before removing the catalog entry that supplies its draft.
      onDeleted?.();
      await client.cancelQueries({ queryKey: queryKeys.ingredients });
      client.setQueryData<Ingredient[]>(queryKeys.ingredients, (catalog) =>
        catalog?.filter((ingredient) => ingredient.id !== id),
      );
    },
    onError: () => client.invalidateQueries({ queryKey: queryKeys.ingredients }),
  });
}

export function useMergeIngredient(
  sourceId: string,
  onMerged?: (result: Saved<Ingredient, MergeWarning>) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (intoId: string) => ingredientsApi.mergeIngredient(sourceId, intoId),
    onSuccess: async (result) => {
      const target = result.data;
      // Move the editor to the target before the source leaves the catalog.
      onMerged?.(result);
      await client.cancelQueries({ queryKey: queryKeys.ingredients });
      client.setQueryData<Ingredient[]>(queryKeys.ingredients, (catalog) =>
        catalog
          ?.filter((item) => item.id !== sourceId)
          .map((item) => (item.id === target.id ? target : item)),
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.ingredients }),
        invalidateIngredientUses(client),
      ]);
    },
    onError: () => client.invalidateQueries({ queryKey: queryKeys.ingredients }),
  });
}
