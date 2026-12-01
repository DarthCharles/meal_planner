import { useState } from "react";

import type { QueryClient, QueryFilters } from "@tanstack/react-query";
import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { compareDesc, parseISO } from "date-fns";

import { api, ApiError } from "../../api";
import { type Locale, t, useI18n } from "../../i18n";
import { queryKeys } from "../../queryKeys";
import type { MealSwapAssignments, Menu, MenuHome, MenuSummary } from "../../types";
import { localDateKey, nextGenerationWeek, startsWithinWeek } from "./menuDates";

export function useShoppingList(id: number) {
  const { locale } = useI18n();
  return useQuery({
    queryKey: [...queryKeys.shoppingLists, id, locale],
    queryFn: ({ signal }) => api.getShoppingList(id, signal),
    // Keep this menu's receipt mounted when the display language changes.
    placeholderData: (previous, query) => (query?.queryKey[1] === id ? previous : undefined),
    enabled: Number.isSafeInteger(id) && id > 0,
    staleTime: 0,
  });
}

export function useMenuHome(now: Date) {
  const { locale } = useI18n();
  const date = localDateKey(now);
  const weekStart = nextGenerationWeek(now).from;
  return useQuery({
    queryKey: [...queryKeys.menuHome, date, weekStart, locale],
    queryFn: ({ signal }) => api.getMenuHome(date, locale, signal),
    // Keep the preview opener mounted while the same menu reloads in another language.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === date && query.queryKey[3] === weekStart ? previous : undefined,
  });
}

export function useMenuSummaries() {
  return useQuery({
    queryKey: queryKeys.menuSummaries,
    queryFn: ({ signal }) => api.getMenuSummaries(signal),
  });
}

export function useMenu(id: number) {
  const { locale } = useI18n();
  return useQuery({
    queryKey: [...queryKeys.menu(id), locale],
    queryFn: ({ signal }) => api.getMenu(id, locale, signal),
    enabled: Number.isSafeInteger(id) && id > 0,
  });
}

export async function updateCachedMenus(
  client: QueryClient,
  updateMenu: (menu: Menu) => Menu,
  seed?: { menu: Menu; locale: Locale },
) {
  const details = { queryKey: seed ? queryKeys.menu(seed.menu.id) : queryKeys.menuDetails };
  const homeEntries: QueryFilters = {
    queryKey: queryKeys.menuHome,
    predicate: (query) => {
      const home = query.state.data as MenuHome | undefined;
      return !seed || !home || home.current_menu?.id === seed.menu.id;
    },
  };
  const filters: QueryFilters[] = [details, homeEntries];
  await Promise.all(filters.map((filter) => client.cancelQueries(filter)));

  client.setQueriesData<Menu>(details, (menu) => menu && updateMenu(menu));
  client.setQueriesData<MenuHome>(homeEntries, (home) =>
    home?.current_menu ? { ...home, current_menu: updateMenu(home.current_menu) } : home,
  );
  if (seed) {
    client.setQueryData<Menu>(
      [...queryKeys.menu(seed.menu.id), seed.locale],
      (menu) => menu ?? seed.menu,
    );
  }

  // A cancelled initial load has no cached menu to patch.
  for (const filter of filters) {
    void client.refetchQueries({
      ...filter,
      type: "active",
      predicate: (query) => query.state.status === "pending",
    });
  }
}

type SwapVariables = { menuId: number; assignments: MealSwapAssignments; locale: Locale };

async function refreshMenusAfterSwap(client: QueryClient, menuId: number, status: number) {
  const filters: QueryFilters[] = [
    { queryKey: queryKeys.menu(menuId) },
    {
      queryKey: queryKeys.menuHome,
      predicate: (query) => {
        const home = query.state.data as MenuHome | undefined;
        return status === 404 || !home || home.current_menu?.id === menuId;
      },
    },
  ];
  if (status === 404) filters.push({ queryKey: queryKeys.menuSummaries });

  await Promise.all(filters.map((filter) => client.cancelQueries(filter)));
  await Promise.all(filters.map((filter) => client.invalidateQueries(filter)));
}

export function useSwapMenuMeals(menuId = 0) {
  const client = useQueryClient();
  const { locale, t } = useI18n();
  const [missingMenuId, setMissingMenuId] = useState<number>();
  const mutationKey = [...queryKeys.menu(menuId), "swap"];
  const pendingFilter = { mutationKey, exact: true, status: "pending" as const };
  const isSaving = useIsMutating(pendingFilter) > 0;
  const [pendingDestination] = useMutationState({
    filters: pendingFilter,
    select: ({ state }) => (state.variables as SwapVariables).assignments[1].assignment_id,
  });
  const { mutate, isSuccess, error, variables, reset } = useMutation({
    mutationKey,
    mutationFn: ({ menuId, assignments, locale }: SwapVariables) =>
      api.swapMenuMeals(menuId, assignments, locale),
    onSuccess: async (menu, { locale }) => {
      await updateCachedMenus(
        client,
        (cached) => (cached.id === menu.id ? { ...cached, days: menu.days } : cached),
        { menu, locale },
      );
    },
    onError: async (error, { menuId }) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 404 && error.code === "menu_not_found") setMissingMenuId(menuId);
      if (error.status === 409 || error.status === 404) {
        await refreshMenusAfterSwap(client, menuId, error.status);
      }
    },
  });

  function submitSwap(assignments: MealSwapAssignments) {
    if (client.isMutating(pendingFilter)) return;
    setMissingMenuId(undefined);
    mutate({ menuId, assignments, locale });
    return true;
  }

  function failureMessage(error: Error) {
    if (error instanceof ApiError) {
      if (error.status === 409) return t("menu.swap.stale_assignment");
      if (error.status === 404 && error.code === "menu_not_found") {
        return t("menu.swap.menu_not_found");
      }
      if (error.status === 404 && error.code === "assignment_not_found") {
        return t("menu.swap.assignment_not_found");
      }
    }
    return error.message || t("menu.swap.failed");
  }

  const currentSwap = variables?.menuId === menuId ? variables : undefined;
  const saveError = !isSaving && currentSwap && error ? failureMessage(error) : undefined;
  return {
    submitSwap,
    reset,
    isSaving,
    destinationId: pendingDestination ?? currentSwap?.assignments[1].assignment_id,
    feedback: isSaving
      ? t("menu.swap.saving")
      : (saveError ?? (currentSwap && isSuccess ? t("menu.swap.saved") : undefined)),
    hasSaveError: saveError !== undefined,
    showMissingMenuNotice: missingMenuId !== undefined && missingMenuId !== menuId,
  };
}

export function useGenerateMenu() {
  const client = useQueryClient();
  const mutationKey = [...queryKeys.menus, "generate"];
  const isPending = useIsMutating({ mutationKey }) > 0;
  const { mutate, error } = useMutation({
    mutationKey,
    mutationFn: async (weekStart: string) => {
      if (nextGenerationWeek(new Date()).from !== weekStart) {
        // A confirmation opened before the UTC week changed cannot authorize the new range.
        void client.invalidateQueries({ queryKey: queryKeys.menus });
        throw new Error(t("menu.next_week.date_changed"));
      }
      return api.generateMenu();
    },
    onSuccess: async (menu) => {
      // An older GET response must not overwrite the generated menu.
      await client.cancelQueries({ queryKey: queryKeys.menus });
      client.setQueriesData<MenuHome>({ queryKey: queryKeys.menuHome }, (home) =>
        home && startsWithinWeek(menu, home.next_week)
          ? { ...home, next_week_menu_id: menu.id, has_saved_menus: true }
          : home,
      );
      client.setQueryData<MenuSummary[]>(
        queryKeys.menuSummaries,
        (summaries) =>
          summaries &&
          [
            { id: menu.id, from: menu.from, to: menu.to },
            ...summaries.filter((item) => item.id !== menu.id && !startsWithinWeek(item, menu)),
          ].sort(
            (left, right) =>
              compareDesc(parseISO(left.from), parseISO(right.from)) || right.id - left.id,
          ),
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.menus }),
        client.invalidateQueries({ queryKey: queryKeys.shoppingLists }),
      ]);
    },
  });
  return { mutate, error, isPending };
}

export function useUpdateMenuPeople(menuId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (people: number) => api.updateMenuPeople(menuId, people),
    onSuccess: async (menu) => {
      await client.cancelQueries({ queryKey: [...queryKeys.shoppingLists, menuId] });
      // Copy only the count: each cached language keeps its own notices.
      await updateCachedMenus(client, (item) =>
        item.id === menu.id ? { ...item, people_count: menu.people_count } : item,
      );
      await client.invalidateQueries({ queryKey: [...queryKeys.shoppingLists, menuId] });
    },
  });
}
