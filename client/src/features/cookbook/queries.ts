import { type QueryFilters, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Home } from "@api/types";

import { cookbookApi, isSessionClosed, menusApi } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { CookbookCopyPayload } from "../../types";
import { localDateKey } from "../menu/menuDates";
import { usePlanWeek } from "../menu/queries";

export function useCookbook(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.cookbook,
    queryFn: ({ signal }) => cookbookApi.list(signal),
    enabled,
  });
}

export function useCookbookFinish() {
  const client = useQueryClient();
  const { mutateAsync: planWeek } = usePlanWeek();

  async function copy(payload: CookbookCopyPayload) {
    const { created, skipped } = await cookbookApi.copy(payload);
    if (isSessionClosed()) return;
    const filters: QueryFilters[] = [
      { queryKey: queryKeys.meals, exact: true },
      { queryKey: queryKeys.homeEntries },
    ];
    await Promise.all(
      [{ queryKey: queryKeys.cookbook }, ...filters].map((filter) => client.cancelQueries(filter)),
    );
    if (isSessionClosed()) return;
    // The cookbook learns of its copies first, so they are never listed as the household's own.
    await client.invalidateQueries({ queryKey: queryKeys.cookbook });
    if (isSessionClosed()) return;
    for (const meal of created) client.setQueryData(queryKeys.meal(meal.id), meal);
    client.setQueryData<typeof created>(
      queryKeys.meals,
      (meals) =>
        meals &&
        [...meals.filter((meal) => !created.some(({ id }) => id === meal.id)), ...created].sort(
          (left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
        ),
    );
    if (created.length || skipped.length) {
      client.setQueriesData<Home>(
        { queryKey: queryKeys.homeEntries },
        (home) => home && { ...home, has_meals: true },
      );
    }
    await Promise.all([
      ...filters.map((filter) => client.invalidateQueries(filter)),
      client.invalidateQueries({ queryKey: queryKeys.ingredients }),
      client.invalidateQueries({ queryKey: queryKeys.allSlotOptions }),
    ]);
  }

  return useMutation({
    mutationFn: async ({ payload, plan }: { payload: CookbookCopyPayload; plan: boolean }) => {
      if (payload.codes.length) await copy(payload);
      if (!plan || isSessionClosed()) return;
      try {
        // Copying may span midnight, and another household member may have planned the week.
        while (!isSessionClosed()) {
          const today = localDateKey(new Date());
          const home = await client.fetchQuery({
            queryKey: queryKeys.home(today),
            queryFn: ({ signal }) => menusApi.getHome(today, signal),
            staleTime: 0,
            networkMode: "always",
          });
          if (today !== localDateKey(new Date())) continue;
          if (home.current_menu || isSessionClosed()) return;
          return await planWeek({ weekStart: home.current_week.week_start });
        }
      } catch {
        // The recipes are saved. Home offers the household its usual planning action.
        return;
      }
    },
  });
}
