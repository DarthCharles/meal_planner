import { useQueryClient } from "@tanstack/react-query";

import type { Meal } from "@api/types";

import { queryKeys } from "../../queryKeys";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";

export function useMealDialog() {
  const { openEditor, preview } = useWorkspaceNavigation();
  const client = useQueryClient();
  const remember = (meal: Meal) => client.setQueryData(queryKeys.meal(meal.id), meal);
  return {
    openCreateMeal: () => openEditor("/meals/new"),
    openMeal: (meal: Meal) => {
      remember(meal);
      preview({ meal: meal.id, name: meal.name });
    },
    openMealById: (id: string, name: string) => preview({ meal: id, name }),
  };
}
