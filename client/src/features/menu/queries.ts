import { useCallback, useEffect, useRef, useState } from "react";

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
import type {
  MealAssignmentChanges,
  MealAssignmentEntry,
  MealSwapAssignments,
  Menu,
  MenuHome,
  MenuSummary,
  SharedShoppingListItem,
} from "../../types";
import { localDateKey, nextGenerationWeek, startsWithinWeek } from "./menuDates";
import { useShoppingListSync } from "./useShoppingListSync";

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

function hasShoppingError(error: unknown, code: string) {
  return error instanceof ApiError && error.status === 404 && error.code === code;
}

function useSharedShoppingList(menuId: number, enabled: boolean, removed: { current: boolean }) {
  const client = useQueryClient();
  const key = queryKeys.sharedShoppingList(menuId);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.getSharedShoppingList(menuId, signal),
    enabled,
    staleTime: 0,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const { refetch, error } = query;
  type ReadResult = Awaited<ReturnType<typeof refetch>>;
  const activeReads = useRef<{ followUp?: Promise<ReadResult> }>();
  useEffect(() => {
    activeReads.current = {};
    return () => {
      activeReads.current = undefined;
    };
  }, [menuId]);

  const read = useCallback(
    async ({ skipIfFetching = false } = {}) => {
      const reads = activeReads.current;
      if (!reads || removed.current) return;

      const fetchList = () => refetch({ cancelRefetch: false });
      const fetching =
        client.getQueryState(queryKeys.sharedShoppingList(menuId))?.fetchStatus === "fetching";
      if (skipIfFetching && (fetching || reads.followUp)) return;
      if (reads.followUp) return reads.followUp;
      if (!fetching) return fetchList();

      // Signals received during a GET share one read that starts after it settles.
      reads.followUp = fetchList().then((result) => {
        reads.followUp = undefined;
        if (
          activeReads.current === reads &&
          !removed.current &&
          !hasShoppingError(result.error, "shopping_menu_not_found")
        ) {
          return fetchList();
        }
        return result;
      });
      return reads.followUp;
    },
    [client, menuId, refetch, removed],
  );

  const verifyingCachedList = query.isFetching && !query.isFetchedAfterMount;
  return {
    data: verifyingCachedList ? undefined : query.data,
    error,
    isPending: query.isPending || verifyingCachedList,
    isFetching: query.isFetching,
    read,
  };
}

export type CheckIntent = { checked: boolean; phase: "pending" | "failed" };

export function useSharedShoppingFlow(menuId: number) {
  const client = useQueryClient();
  const [menuRemoved, setMenuRemoved] = useState(false);
  const [purchaseChanged, setPurchaseChanged] = useState(false);
  const [checks, setChecks] = useState<ReadonlyMap<number, CheckIntent>>(() => new Map());
  const currentChecks = useRef(checks);
  const removed = useRef(false);

  const updateChecks = useCallback((next: ReadonlyMap<number, CheckIntent>) => {
    currentChecks.current = next;
    setChecks(next);
  }, []);
  const markMenuRemoved = useCallback(() => {
    removed.current = true;
    setMenuRemoved(true);
    updateChecks(new Map());
    void client.cancelQueries({ queryKey: queryKeys.sharedShoppingList(menuId), exact: true });
  }, [client, menuId, updateChecks]);

  const {
    data: list,
    error: readError,
    isPending,
    isFetching,
    read,
  } = useSharedShoppingList(menuId, !menuRemoved, removed);

  const missingMenu = hasShoppingError(readError, "shopping_menu_not_found");
  useEffect(() => {
    if (missingMenu) markMenuRemoved();
  }, [missingMenu, markMenuRemoved]);
  useShoppingListSync(menuId, !menuRemoved && !missingMenu, read);

  useEffect(() => {
    if (list === undefined) return;
    const items = new Map(list?.items.map((item) => [item.id, item]));
    const next = new Map(currentChecks.current);
    for (const [id, intent] of next) {
      const item = items.get(id);
      if (!item || (intent.phase === "failed" && Boolean(item.checked_at) === intent.checked)) {
        next.delete(id);
      }
    }
    if (next.size !== currentChecks.current.size) updateChecks(next);
  }, [list, updateChecks]);

  const {
    mutate: start,
    error: startError,
    isPending: isStarting,
  } = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: () => {
      if (!navigator.onLine) throw new Error(t("api.network_error"));
      return api.startShopping(menuId);
    },
    onSuccess: async () => {
      await read();
    },
    onError: (error) => {
      if (hasShoppingError(error, "shopping_menu_not_found")) markMenuRemoved();
    },
  });
  const { mutateAsync: writeCheck } = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: ({ id, checked }: { id: number; checked: boolean }) => {
      if (!navigator.onLine) throw new Error(t("api.network_error"));
      return api.updateShoppingCheck(menuId, id, { checked });
    },
  });

  async function changeCheck(item: SharedShoppingListItem, checked: boolean) {
    const id = item.id;
    const existing = currentChecks.current.get(id);
    if (removed.current || existing?.phase === "pending") return;
    const pending: CheckIntent = { checked, phase: "pending" };
    function finish(intent?: CheckIntent) {
      if (currentChecks.current.get(id) !== pending) return;
      const next = new Map(currentChecks.current);
      if (intent) next.set(id, intent);
      else next.delete(id);
      updateChecks(next);
    }
    const failed: CheckIntent = { checked, phase: "failed" };
    updateChecks(new Map(currentChecks.current).set(id, pending));

    if (existing?.phase === "failed") {
      // The last PATCH may have committed even if its response never arrived.
      const result = await read();
      if (removed.current || currentChecks.current.get(id) !== pending) return;
      if (!result || result.error) {
        finish(failed);
        return;
      }
      const current = result.data?.items.find((entry) => entry.id === id);
      if (!current || Boolean(current.checked_at) === checked) {
        finish();
        return;
      }
    }

    try {
      await writeCheck({ id, checked });
    } catch (error) {
      if (removed.current) return;
      if (hasShoppingError(error, "shopping_menu_not_found")) {
        markMenuRemoved();
      } else if (
        hasShoppingError(error, "shopping_list_not_found") ||
        hasShoppingError(error, "shopping_item_not_found")
      ) {
        if (hasShoppingError(error, "shopping_item_not_found")) setPurchaseChanged(true);
        await read();
        finish();
      } else {
        finish(failed);
      }
      return;
    }
    await read();
    finish();
  }

  return {
    list,
    readError,
    isPending,
    isFetching,
    read,
    start,
    startError,
    isStarting,
    checks,
    changeCheck,
    purchaseChanged,
    menuRemoved: menuRemoved || missingMenu,
  };
}

function menuHomeOptions(now: Date, locale: Locale) {
  const date = localDateKey(now);
  const weekStart = nextGenerationWeek(now).from;
  return {
    queryKey: [...queryKeys.menuHome, date, weekStart, locale],
    queryFn: ({ signal }: { signal: AbortSignal }) => api.getMenuHome(date, locale, signal),
  };
}

export function useMenuHome(now: Date) {
  const { locale } = useI18n();
  const options = menuHomeOptions(now, locale);
  return useQuery({
    ...options,
    // Keep the preview opener mounted while the same menu reloads in another language.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === options.queryKey[2] && query.queryKey[3] === options.queryKey[3]
        ? previous
        : undefined,
  });
}

export function useMenuSummaries() {
  return useQuery({
    queryKey: queryKeys.menuSummaries,
    queryFn: ({ signal }) => api.getMenuSummaries(signal),
  });
}

function menuOptions(id: number, locale: Locale) {
  return {
    queryKey: [...queryKeys.menu(id), locale],
    queryFn: ({ signal }: { signal: AbortSignal }) => api.getMenu(id, locale, signal),
  };
}

export function useMenu(id: number) {
  const { locale } = useI18n();
  return useQuery({ ...menuOptions(id, locale), enabled: Number.isSafeInteger(id) && id > 0 });
}

export function useReplacementMenu(menuId: number, homeDate?: Date) {
  const { locale } = useI18n();
  return useQuery<Menu | MenuHome, Error, Menu | null>({
    ...(homeDate ? menuHomeOptions(homeDate, locale) : menuOptions(menuId, locale)),
    refetchOnMount: false,
    select: (data) => {
      const menu = "current_menu" in data ? data.current_menu : data;
      return menu?.id === menuId ? menu : null;
    },
  });
}

export function useReplacementCandidates(menuId: number, assignmentId: number, enabled: boolean) {
  const { locale } = useI18n();
  return useQuery({
    queryKey: [...queryKeys.replacementCandidates(menuId), assignmentId, locale],
    queryFn: ({ signal }) => api.getReplacementCandidates(menuId, assignmentId, locale, signal),
    enabled,
    staleTime: 0,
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

type AssignmentVariables = { menuId: number; locale: Locale } & (
  { assignments: MealAssignmentChanges } | { unusedMeal: MealAssignmentEntry }
);

function assignmentSaveFilter(menuId: number) {
  return {
    mutationKey: [...queryKeys.menu(menuId), "meal-assignments"],
    exact: true,
    status: "pending" as const,
  };
}

export function isAssignmentConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.status === 409 || error.status === 404);
}

async function refreshMenusAfterAssignment(client: QueryClient, menuId: number, status: number) {
  const filters: QueryFilters[] = [
    { queryKey: queryKeys.menu(menuId) },
    { queryKey: queryKeys.replacementCandidates(menuId) },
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

export function useMealAssignmentSave(menuId: number, onMissingMenu?: (id: number) => void) {
  const client = useQueryClient();
  const { mutationKey } = assignmentSaveFilter(menuId);
  const mutation = useMutation({
    mutationKey,
    mutationFn: (variables: AssignmentVariables) => {
      const { menuId, locale } = variables;
      return "unusedMeal" in variables
        ? api.replaceWithUnusedMeal(menuId, variables.unusedMeal, locale)
        : api.updateMealAssignments(menuId, variables.assignments, locale);
    },
    onSuccess: async (menu, variables) => {
      await updateCachedMenus(
        client,
        (cached) => (cached.id === menu.id ? { ...cached, days: menu.days } : cached),
        { menu, locale: variables.locale },
      );
      void client.invalidateQueries({
        queryKey: queryKeys.replacementCandidates(menu.id),
        refetchType: "none",
      });
      if ("unusedMeal" in variables || variables.assignments.length === 1) {
        const receipt = { queryKey: [...queryKeys.shoppingLists, menu.id] };
        await client.cancelQueries(receipt);
        // The assignment is confirmed. Let the receipt refresh without holding the editor open.
        void client.invalidateQueries({ ...receipt, refetchType: "all" });
      }
    },
    onError: async (error, { menuId }) => {
      if (!isAssignmentConflict(error)) return;
      if (error.status === 404 && error.code === "menu_not_found") onMissingMenu?.(menuId);
      await refreshMenusAfterAssignment(client, menuId, error.status);
    },
  });
  return {
    mutate: mutation.mutate,
    mutateAsync: mutation.mutateAsync,
    reset: mutation.reset,
    isSuccess: mutation.isSuccess,
    isPending: mutation.isPending,
    error: mutation.error,
    variables: mutation.variables,
    isLocked: () => client.isMutating(assignmentSaveFilter(menuId)) > 0,
  };
}

export function useSwapMenuMeals(menuId = 0) {
  const { locale, t } = useI18n();
  const [missingMenuId, setMissingMenuId] = useState<number>();
  const pendingFilter = assignmentSaveFilter(menuId);
  const isSaving = useIsMutating(pendingFilter) > 0;
  const [pendingAssignments] = useMutationState({
    filters: pendingFilter,
    select: ({ state }) => {
      const variables = state.variables as AssignmentVariables | undefined;
      return variables && "assignments" in variables ? variables.assignments : undefined;
    },
  });
  const { mutate, isSuccess, error, variables, reset, isLocked } = useMealAssignmentSave(
    menuId,
    setMissingMenuId,
  );

  function submitSwap(assignments: MealSwapAssignments) {
    if (isLocked()) return;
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

  const currentSwap =
    variables && variables.menuId === menuId && "assignments" in variables ? variables : undefined;
  const saveError = !isSaving && currentSwap && error ? failureMessage(error) : undefined;
  return {
    submitSwap,
    reset,
    isSaving,
    destinationId:
      pendingAssignments?.[1]?.assignment_id ?? currentSwap?.assignments[1]?.assignment_id,
    feedback: isSaving
      ? t(pendingAssignments?.length === 2 ? "menu.swap.saving" : "menu.replace.saving")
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
