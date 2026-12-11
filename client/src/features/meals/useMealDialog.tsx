import type { Meal } from "@api/types";

import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";

export function useMealDialog() {
  const { openEditor, preview } = useWorkspaceNavigation();
  return {
    openCreateMeal: (opener: HTMLElement | null) => openEditor("/meals/new", opener),
    openMeal: (meal: Meal) => preview({ meal: meal.id, name: meal.name }),
  };
}
