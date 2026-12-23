import { useCallback, useMemo, useRef, useState } from "react";

import type { QueryClient, QueryFilters } from "@tanstack/react-query";
import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  Home,
  Menu,
  MenuSummary,
  ShoppingList,
  ShoppingListItem,
  ShoppingListItemCheck,
} from "@api/types";

import { isApiError, isSessionClosed, menusApi, shoppingListApi } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { ShoppingListEvent } from "../../types";
import { isCurrentWeek } from "./menuDates";
import { applyItem, eventAction, newerList } from "./shoppingSync";
import type { SlotChange } from "./slotChanges";
import { useShoppingListSync } from "./useShoppingListSync";

function getCachedWeek(client: QueryClient, today: string) {
  let newest: Home | undefined;
  let updatedAt = -1;
  for (const [key, home] of client.getQueriesData<Home>({ queryKey: queryKeys.homeEntries })) {
    const timestamp = client.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (home && timestamp > updatedAt && isCurrentWeek(home.current_week, today)) {
      newest = home;
      updatedAt = timestamp;
    }
  }
  return newest;
}

export function useHome(today: string) {
  const client = useQueryClient();
  const cachedWeek = () => getCachedWeek(client, today);
  const { data, isPending, isError, error, isFetching, fetchStatus, isPlaceholderData, refetch } =
    useQuery<Home>({
      queryKey: queryKeys.home(today),
      queryFn: ({ signal }) => menusApi.getHome(today, signal),
      placeholderData: cachedWeek,
    });
  // QueryObserver only returns placeholder data while the new query is pending.
  return {
    data: data ?? (isError ? cachedWeek() : undefined),
    isPending,
    isError,
    error,
    isFetching,
    hasUnconfirmedData: isError || isPlaceholderData || fetchStatus !== "idle",
    refetch,
  };
}

export function useMenuSummaries() {
  return useQuery({
    queryKey: queryKeys.menuSummaries,
    queryFn: ({ signal }) => menusApi.getMenus(signal),
  });
}

export function useMenu(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.menu(id ?? ""),
    queryFn: ({ signal }) => menusApi.getMenu(id!, signal),
    enabled: !!id,
  });
}

export function useEditedMenu(menuId: string) {
  return useQuery({
    queryKey: queryKeys.menu(menuId),
    queryFn: ({ signal }) => menusApi.getMenu(menuId, signal),
    refetchOnMount: false,
  });
}

export function useSlotOptions(menuId: string, slotId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.slotOption(menuId, slotId),
    queryFn: ({ signal }) => menusApi.getSlotOptions(menuId, slotId, signal),
    enabled,
    staleTime: 0,
  });
}

/** Updates every cached copy of menus: menu details and Home's current menu. */
export async function updateCachedMenus(client: QueryClient, updateMenu: (menu: Menu) => Menu) {
  const filters: QueryFilters[] = [
    { queryKey: queryKeys.menuDetails },
    { queryKey: queryKeys.homeEntries },
  ];
  await Promise.all(filters.map((filter) => client.cancelQueries(filter)));
  client.setQueriesData<Menu>(
    { queryKey: queryKeys.menuDetails },
    (menu) => menu && updateMenu(menu),
  );
  client.setQueriesData<Home>({ queryKey: queryKeys.homeEntries }, (home) =>
    home?.current_menu ? { ...home, current_menu: updateMenu(home.current_menu) } : home,
  );
  // A cancelled initial load has no cached menu to patch.
  for (const filter of filters) {
    void client.refetchQueries({
      ...filter,
      type: "active",
      predicate: (query) => query.state.status === "pending",
    });
  }
}

async function storeMenu(client: QueryClient, menu: Menu) {
  await updateCachedMenus(client, (cached) => (cached.id === menu.id ? menu : cached));
  client.setQueryData(queryKeys.menu(menu.id), menu);
}

/** Shopping data that follows a menu: its preview and its checklist's `stale` flag. */
function invalidateMenuShopping(client: QueryClient, menuId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.shoppingPreview(menuId) }),
    client.invalidateQueries({ queryKey: queryKeys.shoppingList(menuId) }),
  ]);
}

function slotChangeFilter(menuId: string) {
  return {
    mutationKey: [...queryKeys.menu(menuId), "slots"],
    exact: true,
    status: "pending" as const,
  };
}

/** Errors after which the menu or its options no longer match what the picker showed. */
const slotConflictCodes = [
  "stale_slot",
  "meal_already_scheduled",
  "slot_not_found",
  "incompatible_meal_type",
  "duplicate_daily_meal",
  "invalid_swap",
  "validation_failed",
];

export function useSlotChange(menuId: string) {
  const client = useQueryClient();
  const { mutationKey } = slotChangeFilter(menuId);
  const mutation = useMutation({
    mutationKey,
    mutationFn: (change: SlotChange) =>
      change.kind === "replace"
        ? menusApi.replaceSlotMeal(menuId, change.slotId, change.payload)
        : menusApi.swapSlots(menuId, change.payload),
    onSuccess: async (menu) => {
      await storeMenu(client, menu);
      void client.invalidateQueries({
        queryKey: queryKeys.slotOptions(menu.id),
        refetchType: "none",
      });
      void invalidateMenuShopping(client, menu.id);
    },
    onError: async (error) => {
      if (isApiError(error, "menu_not_found")) {
        await client.invalidateQueries({ queryKey: queryKeys.menus });
      } else if (isApiError(error, ...slotConflictCodes)) {
        await Promise.all([
          client.invalidateQueries({ queryKey: queryKeys.menu(menuId) }),
          client.invalidateQueries({ queryKey: queryKeys.homeEntries }),
          client.invalidateQueries({ queryKey: queryKeys.slotOptions(menuId) }),
        ]);
      }
    },
  });
  return {
    mutateAsync: mutation.mutateAsync,
    variables: mutation.variables,
    isPending: mutation.isPending,
    error: mutation.error,
    isLocked: () => client.isMutating(slotChangeFilter(menuId)) > 0,
  };
}

const planWeekMutationKey = [...queryKeys.menus, "plan"];
type PlanWeek = { weekStart: string } | { menuId: string; today: string };

export function useMenuEditStatus(menuId: string) {
  const { isPending: isRegenerating, error: regenerationError } = useLatestPlanAttempt(
    (plan) => "menuId" in plan && plan.menuId === menuId,
  );
  return {
    isSaving: useIsMutating(slotChangeFilter(menuId)) > 0,
    isRegenerating,
    regenerationError,
  };
}

function addSummary(summaries: MenuSummary[] | undefined, menu: Menu) {
  if (!summaries) return summaries;
  const { id, week_start, week_end, people_count } = menu;
  return [
    { id, week_start, week_end, people_count },
    ...summaries.filter((item) => item.id !== id),
  ].sort((left, right) => right.week_start.localeCompare(left.week_start));
}

function useLatestPlanAttempt(matches: (plan: PlanWeek) => boolean) {
  const attempts = useMutationState({
    filters: {
      mutationKey: planWeekMutationKey,
      exact: true,
      predicate: ({ state }) => {
        const plan = state.variables as PlanWeek | undefined;
        return plan !== undefined && matches(plan);
      },
    },
  });
  const latest = attempts[attempts.length - 1];
  return { isPending: latest?.status === "pending", error: latest?.error ?? null };
}

export function usePlanningWeek(weekStart: string) {
  return useLatestPlanAttempt((plan) => "weekStart" in plan && plan.weekStart === weekStart);
}

/** Plans a new week, or replans a saved menu without locking edits on other weeks. */
export function usePlanWeek() {
  const client = useQueryClient();

  function refreshList() {
    return Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.homeEntries }),
      client.invalidateQueries({ queryKey: queryKeys.menuSummaries }),
    ]);
  }

  return useMutation({
    mutationKey: planWeekMutationKey,
    mutationFn: (plan: PlanWeek) =>
      "weekStart" in plan
        ? menusApi.createMenu(plan.weekStart)
        : menusApi.regenerateMenu(plan.menuId, plan.today),
    onSuccess: async (menu, plan) => {
      if ("menuId" in plan) {
        await storeMenu(client, menu);
        await Promise.all([
          client.invalidateQueries({
            queryKey: queryKeys.slotOptions(menu.id),
            refetchType: "none",
          }),
          invalidateMenuShopping(client, menu.id),
        ]);
        return;
      }

      // An older GET response must not overwrite the new menu or its summary.
      await Promise.all([
        client.cancelQueries({ queryKey: queryKeys.homeEntries }),
        client.cancelQueries({ queryKey: queryKeys.menuSummaries }),
      ]);
      client.setQueriesData<Home>(
        { queryKey: queryKeys.homeEntries },
        (home) =>
          home && {
            ...home,
            current_menu:
              home.current_week.week_start === menu.week_start ? menu : home.current_menu,
            next_week_menu_id:
              home.next_week.week_start === menu.week_start ? menu.id : home.next_week_menu_id,
            has_menus: true,
          },
      );
      client.setQueryData<MenuSummary[]>(queryKeys.menuSummaries, (summaries) =>
        addSummary(summaries, menu),
      );
      client.setQueryData(queryKeys.menu(menu.id), menu);
      await refreshList();
    },
    onError: (error, plan) => {
      if (isApiError(error, "menu_exists")) return refreshList();
      if ("menuId" in plan && isApiError(error, "menu_not_found", "menu_in_past")) {
        return client.invalidateQueries({ queryKey: queryKeys.menus });
      }
    },
  });
}

export function useUpdateMenuPeople(menuId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (people: number) => menusApi.updateMenuPeople(menuId, people),
    onSuccess: async (menu) => {
      await updateCachedMenus(client, (item) =>
        item.id === menu.id ? { ...item, people_count: menu.people_count } : item,
      );
      client.setQueryData<MenuSummary[]>(queryKeys.menuSummaries, (summaries) =>
        summaries?.map((item) =>
          item.id === menu.id ? { ...item, people_count: menu.people_count } : item,
        ),
      );
      await invalidateMenuShopping(client, menuId);
    },
  });
}

export function useShoppingPreview(menuId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.shoppingPreview(menuId),
    queryFn: ({ signal }) => shoppingListApi.getShoppingPreview(menuId, signal),
    enabled,
    staleTime: 0,
  });
}

/** Reads the shared checklist with `If-None-Match`, keeping the list it already has on `304`. */
function useSharedShoppingList(menuId: string, enabled: boolean) {
  const client = useQueryClient();
  const key = queryKeys.shoppingList(menuId);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const cached = client.getQueryData<ShoppingList | null>(key);
      const result = await shoppingListApi.getShoppingList(menuId, cached, signal);
      const current = client.getQueryData<ShoppingList | null>(key);
      if (result.notModified) return current ?? null;
      return newerList(current, result.list);
    },
    enabled,
    staleTime: 0,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return { query, read: query.refetch };
}

export type CheckIntent =
  { checked: boolean; phase: "pending" } | { checked: boolean; phase: "failed"; error: unknown };

export function useSharedShoppingFlow(menuId: string) {
  const client = useQueryClient();
  const key = useMemo(() => queryKeys.shoppingList(menuId), [menuId]);
  const [menuRemoved, setMenuRemoved] = useState(false);
  const [purchaseChanged, setPurchaseChanged] = useState(false);
  const [checks, setChecks] = useState<ReadonlyMap<string, CheckIntent>>(() => new Map());
  const currentChecks = useRef(checks);
  const updateChecks = useCallback((next: ReadonlyMap<string, CheckIntent>) => {
    currentChecks.current = next;
    setChecks(next);
  }, []);

  const {
    query: { data: list, error: readError, isPending, isFetching },
    read,
  } = useSharedShoppingList(menuId, !menuRemoved);
  const missingMenu = isApiError(readError, "menu_not_found");

  const storeList = useCallback(
    (next: ShoppingList) =>
      client.setQueryData<ShoppingList | null>(key, (cached) => newerList(cached, next)),
    [client, key],
  );

  const onEvent = useCallback(
    (event: ShoppingListEvent) => {
      if (isSessionClosed()) return;
      const action = eventAction(client.getQueryData<ShoppingList | null>(key), event);
      if (action.type === "apply") client.setQueryData(key, action.list);
      else if (action.type === "read") void read();
      else if (action.type === "menu_changed") {
        void read();
        void client.invalidateQueries({ queryKey: queryKeys.menu(menuId) });
        void client.invalidateQueries({ queryKey: queryKeys.homeEntries });
        void client.invalidateQueries({ queryKey: queryKeys.shoppingPreview(menuId) });
      }
    },
    [client, key, menuId, read],
  );
  useShoppingListSync(menuId, !menuRemoved && !missingMenu, read, onEvent);

  function failedForMenu(error: unknown) {
    if (!isApiError(error, "menu_not_found")) return false;
    setMenuRemoved(true);
    return true;
  }

  const {
    mutate: start,
    error: startError,
    isPending: isStarting,
  } = useMutation({
    mutationFn: () => shoppingListApi.startShopping(menuId),
    onSuccess: storeList,
    onError: failedForMenu,
  });
  const {
    mutate: refresh,
    error: refreshError,
    isPending: isRefreshing,
  } = useMutation({
    mutationFn: () => shoppingListApi.refreshShoppingList(menuId),
    onSuccess: storeList,
    onError: (error) => {
      if (!failedForMenu(error) && isApiError(error, "shopping_list_not_found")) void read();
    },
  });

  function applyCheck({ item, version }: ShoppingListItemCheck) {
    const cached = client.getQueryData<ShoppingList | null>(key);
    if (!cached || version <= cached.version) return;
    const next = applyItem(cached, item, version);
    // A gap in versions means another change was missed: apply ours, then read the rest.
    if (next) client.setQueryData(key, next);
    else {
      client.setQueryData(key, {
        ...cached,
        items: cached.items.map((entry) => (entry.id === item.id ? item : entry)),
      });
      void read();
    }
  }

  async function changeCheck(item: ShoppingListItem, checked: boolean) {
    const id = item.id;
    if (menuRemoved || currentChecks.current.get(id)?.phase === "pending") return;
    const pending: CheckIntent = { checked, phase: "pending" };
    updateChecks(new Map(currentChecks.current).set(id, pending));
    const finish = (intent?: CheckIntent) => {
      if (currentChecks.current.get(id) !== pending) return;
      const next = new Map(currentChecks.current);
      if (intent) next.set(id, intent);
      else next.delete(id);
      updateChecks(next);
    };
    try {
      // Checking is an idempotent set, so retrying after a lost response is safe.
      applyCheck(await shoppingListApi.checkShoppingItem(menuId, id, checked));
      finish();
    } catch (error) {
      if (failedForMenu(error)) return;
      if (isApiError(error, "shopping_list_item_not_found", "shopping_list_not_found")) {
        if (isApiError(error, "shopping_list_item_not_found")) setPurchaseChanged(true);
        finish();
        void read();
      } else {
        finish({ checked, phase: "failed", error });
      }
    }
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
    refresh,
    refreshError,
    isRefreshing,
    checks,
    changeCheck,
    purchaseChanged,
    menuRemoved: menuRemoved || missingMenu,
  };
}
