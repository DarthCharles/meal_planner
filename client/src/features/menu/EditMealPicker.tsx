import {
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Button, Input } from "@darthcharles/greda";
import { Dices, LoaderCircle, X } from "@darthcharles/greda/icons";

import { isApiError } from "../../api";
import { searchableName } from "../../components/collectionSearch";
import { Notice } from "../../components/Notice";
import { SkeletonButton } from "../../components/SkeletonButton";
import { SkeletonText } from "../../components/SkeletonText";
import { formatList, getLocale, t, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { mealTypeLabel } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";
import { useMeals } from "../meals/queries";
import { useEditedMenu, useSlotChange, useSlotOptions } from "./queries";
import type { MissingSlot, SlotChange } from "./slotChanges";
import { findSlot, type ScheduledSlot } from "./slots";

export function editSlotLabel({ weekday, meal_type }: { weekday: string; meal_type: string }) {
  const day = dayLabel(weekday);
  return {
    day: getLocale() === "es" ? day.toLowerCase() : day,
    type: mealTypeLabel(meal_type).toLowerCase(),
  };
}

export function editMealTitle({ day, slot }: ScheduledSlot) {
  return t(
    "menu.edit.meal_title",
    editSlotLabel({ weekday: day.weekday, meal_type: slot.meal_type }),
  );
}

export function EditMealPicker({
  menuId,
  initialSlot,
  close,
  blockDismissal,
  onMissing,
  onSaved,
}: {
  menuId: string;
  initialSlot: ScheduledSlot;
  close: () => void;
  blockDismissal: (blocked: boolean) => void;
  onMissing: (code: MissingSlot) => void;
  onSaved: (change: SlotChange, mealName: string) => void;
}) {
  const { locale, t } = useI18n();
  const slotId = initialSlot.slot.id;
  const searchInput = useRef<HTMLInputElement>(null);
  const firstMatch = useRef<HTMLButtonElement>(null);
  const emptySwaps = useRef<HTMLParagraphElement>(null);
  const replacementId = useId();
  const [search, setSearch] = useState("");
  const [randomPick, setRandomPick] = useState<{ id: string; name: string }>();
  const {
    data: menu,
    isError: menuFailed,
    error: menuError,
    isFetching: fetchingMenu,
    fetchStatus: menuFetchStatus,
    refetch: reloadMenu,
  } = useEditedMenu(menuId);
  const {
    mutateAsync,
    isPending: saving,
    variables: changeInProgress,
    error: saveError,
    isLocked,
  } = useSlotChange(menuId);
  const found = menu && findSlot(menu, slotId);
  const current = found?.day.weekday === initialSlot.day.weekday ? found : undefined;
  const ready = !!current && !menuFailed && menuFetchStatus === "idle";
  const {
    data: slotOptions,
    fetchStatus: optionsFetchStatus,
    isError: optionsFailed,
    error: optionsError,
    refetch: reloadOptions,
  } = useSlotOptions(menuId, slotId, ready);
  const missingMenu =
    isApiError(menuError, "menu_not_found") ||
    isApiError(saveError, "menu_not_found") ||
    isApiError(optionsError, "menu_not_found");
  const missingSlot =
    (!!menu && !menuFailed && !current) ||
    isApiError(optionsError, "slot_not_found") ||
    isApiError(saveError, "slot_not_found");

  const options = slotOptions?.slot_id === slotId ? slotOptions : undefined;
  const swaps = options?.swaps ?? [];
  const replacements = options?.replacements ?? [];
  const { data: meals, isError: mealsFailed } = useMeals({
    enabled: ready && !missingMenu && !missingSlot && replacements.length > 0,
  });
  const mealTypes = new Map(mealsFailed ? [] : meals?.map((meal) => [meal.id, meal.meal_types]));
  const searchTerm = searchableName(search.trim());
  const matches = (name: string) => searchableName(name).includes(searchTerm);
  const matchingSwaps = swaps.filter(({ meal }) => matches(meal.name));
  const matchingReplacements = replacements.filter(({ name }) => matches(name));
  const canPick =
    ready &&
    !missingMenu &&
    !missingSlot &&
    !saving &&
    !!options &&
    !optionsFailed &&
    optionsFetchStatus === "idle";
  const expectedMealId = current?.slot.meal.id;
  const loadingOptions = !options && !menuFailed && !optionsFailed && !missingMenu && !missingSlot;
  const luckyContent = (
    <>
      <Dices aria-hidden="true" />
      <span className="hidden desktop:inline">{t("menu.picker.lucky")}</span>
    </>
  );

  useEffect(() => {
    if (!missingMenu && !missingSlot) return;
    onMissing(missingMenu ? "menu_not_found" : "slot_not_found");
    close();
  }, [close, missingMenu, missingSlot, onMissing]);

  useLayoutEffect(() => {
    if (!randomPick) return;
    const button = document.getElementById(`${replacementId}-${randomPick.id}`);
    button?.closest("li")?.scrollIntoView({ block: "nearest" });
    button?.focus({ preventScroll: true });
  }, [randomPick, replacementId]);

  function rollMeal() {
    if (!canPick || isLocked()) return;
    const pool =
      replacements.length > 1
        ? replacements.filter(({ id }) => id !== randomPick?.id)
        : replacements;
    const meal = pool[Math.floor(Math.random() * pool.length)];
    if (!meal) return;
    if (!matches(meal.name)) setSearch("");
    setRandomPick({ id: meal.id, name: meal.name });
  }

  async function saveMeal(change: SlotChange, name: string) {
    if (!canPick || isLocked()) return;
    setRandomPick(undefined);
    blockDismissal(true);
    try {
      await mutateAsync(change);
      onSaved(change, name);
      close();
    } catch {
      // The mutation exposes the error and refreshes stale menu data.
    } finally {
      blockDismissal(false);
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-xs">
      <p className="m-0 shrink-0 wrap-anywhere rounded-md surface-secondary px-sm py-xs text-body">
        {t("menu.picker.current", { name: (current ?? initialSlot).slot.meal.name })}
      </p>
      {!menuFailed && !missingMenu && !missingSlot && (
        <div className="flex shrink-0 items-center gap-xs">
          <Input
            ref={searchInput}
            type="text"
            role="searchbox"
            enterKeyHint="search"
            aria-label={t("menu.picker.search")}
            placeholder={t("menu.picker.search")}
            className="min-w-0 flex-1"
            value={search}
            disabled={saving}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (canPick) (firstMatch.current ?? emptySwaps.current)?.focus();
            }}
            onChange={(event) => {
              setSearch(event.target.value);
              setRandomPick(undefined);
            }}
          />
          {search && (
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0"
              aria-label={t("menu.picker.clear_search")}
              disabled={saving}
              onClick={() => {
                setSearch("");
                setRandomPick(undefined);
                searchInput.current?.focus();
              }}
            >
              <X aria-hidden="true" />
            </Button>
          )}
          {replacements.length > 0 && (
            <Button
              variant="outline"
              className="shrink-0"
              disabled={!canPick}
              aria-label={t("menu.picker.lucky")}
              aria-description={t("menu.picker.lucky_description")}
              onClick={rollMeal}
            >
              {luckyContent}
            </Button>
          )}
          {loadingOptions && (
            <SkeletonButton variant="outline" className="shrink-0">
              {luckyContent}
            </SkeletonButton>
          )}
        </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">
        {saving
          ? t("menu.picker.saving")
          : randomPick && t("menu.picker.random_recipe", { name: randomPick.name })}
      </p>
      {saveError && !missingMenu && !missingSlot && <Notice>{errorMessage(saveError)}</Notice>}
      <div className="min-h-0 flex-1 space-y-sm overflow-y-auto overscroll-contain p-2xs">
        {menuFailed ? (
          <div className="space-y-xs">
            <Notice>{errorMessage(menuError, "menu.picker.refresh_failed")}</Notice>
            <Button variant="outline" disabled={fetchingMenu} onClick={() => void reloadMenu()}>
              {t(fetchingMenu ? "menu.screen.retrying" : "common.try_again")}
            </Button>
          </div>
        ) : optionsFailed && !saving ? (
          <div className="space-y-xs">
            <Notice>{errorMessage(optionsError)}</Notice>
            <Button
              variant="outline"
              disabled={!ready || optionsFetchStatus !== "idle"}
              onClick={() => void reloadOptions()}
            >
              {t(optionsFetchStatus === "fetching" ? "menu.screen.retrying" : "common.try_again")}
            </Button>
          </div>
        ) : options && expectedMealId !== undefined ? (
          <>
            <PickerSection
              title={t("menu.picker.swaps")}
              count={matchingSwaps.length}
              empty={t(swaps.length ? "menu.picker.no_swap_match" : "menu.picker.no_swaps")}
              emptyRef={emptySwaps}
            >
              {matchingSwaps.map((swap, index) => {
                const { name } = swap.meal;
                const labels = editSlotLabel(swap);
                const pending =
                  saving &&
                  changeInProgress?.kind === "swap" &&
                  changeInProgress.payload.b.slot_id === swap.slot_id;
                return (
                  <PickerRow
                    key={swap.slot_id}
                    name={name}
                    detail={t("menu.picker.swap_slot", {
                      day: labels.day,
                      meal_time: locale === "es" ? mealTypeLabel(swap.meal_type) : labels.type,
                    })}
                    actionRef={index === 0 ? firstMatch : undefined}
                    actionLabel={t("menu.picker.swap_recipe", { name, ...labels })}
                    actionText={t("menu.picker.swap")}
                    disabled={!canPick}
                    pending={pending}
                    onAction={() =>
                      void saveMeal(
                        {
                          kind: "swap",
                          payload: {
                            a: { slot_id: slotId, expected_meal_id: expectedMealId },
                            b: { slot_id: swap.slot_id, expected_meal_id: swap.meal.id },
                          },
                        },
                        name,
                      )
                    }
                  />
                );
              })}
            </PickerSection>
            <PickerSection
              title={t("menu.picker.replacements")}
              count={matchingReplacements.length}
              empty={t(
                replacements.length
                  ? "menu.picker.no_replacement_match"
                  : "menu.picker.no_replacements",
              )}
            >
              {matchingReplacements.map(({ id, name }, index) => {
                const types = mealTypes.get(id);
                const pending =
                  saving &&
                  changeInProgress?.kind === "replace" &&
                  changeInProgress.payload.meal_id === id;
                return (
                  <PickerRow
                    key={id}
                    name={name}
                    detail={types && formatList(types.map(mealTypeLabel))}
                    actionRef={!matchingSwaps.length && index === 0 ? firstMatch : undefined}
                    actionId={`${replacementId}-${id}`}
                    actionLabel={t("menu.picker.use_recipe", { name })}
                    actionText={t("menu.picker.use")}
                    disabled={!canPick}
                    pending={pending}
                    onAction={() =>
                      void saveMeal(
                        {
                          kind: "replace",
                          slotId,
                          payload: { expected_meal_id: expectedMealId, meal_id: id },
                        },
                        name,
                      )
                    }
                  />
                );
              })}
            </PickerSection>
          </>
        ) : (
          <PickerSkeleton />
        )}
      </div>
    </div>
  );
}

function PickerSection({
  title,
  count,
  empty,
  emptyRef,
  children,
}: {
  title: string;
  count?: number;
  empty?: string;
  emptyRef?: Ref<HTMLParagraphElement>;
  children?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} aria-hidden={count === undefined || undefined}>
      <div className="relative">
        <h3 className="m-0 flex items-baseline justify-between gap-xs text-label">
          <span id={titleId}>{title}</span>
          <span className="text-caption text-muted-foreground">{count}</span>
        </h3>
        {count === undefined && (
          <div className="absolute end-0 top-0">
            <SkeletonText className="w-xs text-caption" />
          </div>
        )}
      </div>
      {count === 0 || !children ? (
        <PickerEmpty empty={empty} emptyRef={emptyRef} />
      ) : (
        <ul className="m-0 list-none p-0">{children}</ul>
      )}
    </section>
  );
}

function PickerEmpty({
  empty,
  emptyRef,
}: {
  empty?: string;
  emptyRef?: Ref<HTMLParagraphElement>;
}) {
  const layout = "m-0 border-t border-secondary py-xs text-caption text-muted-foreground";
  return empty ? (
    <p ref={emptyRef} tabIndex={emptyRef ? -1 : undefined} className={layout}>
      {empty}
    </p>
  ) : (
    <div className={layout}>
      <SkeletonText className="w-2/3" />
    </div>
  );
}

function PickerSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t("menu.picker.loading")} className="space-y-sm">
      <PickerSection title={t("menu.picker.swaps")} />
      <PickerSection title={t("menu.picker.replacements")}>
        {[0, 1].map((row) => (
          <PickerRow key={row} actionText={t("menu.picker.use")} />
        ))}
      </PickerSection>
    </div>
  );
}

function PickerRow({
  name,
  detail,
  actionRef,
  actionId,
  actionLabel,
  actionText,
  disabled,
  pending,
  onAction,
}: {
  name?: string;
  detail?: string;
  actionRef?: Ref<HTMLButtonElement>;
  actionId?: string;
  actionLabel?: string;
  actionText: string;
  disabled?: boolean;
  pending?: boolean;
  onAction?: () => void;
}) {
  return (
    <li className="flex min-w-0 items-center justify-between gap-xs border-t border-secondary py-2xs">
      <div className="min-w-0 wrap-anywhere">
        {onAction ? (
          <>
            <p className="m-0 text-body">{name}</p>
            {detail && <p className="m-0 text-caption text-muted-foreground">{detail}</p>}
          </>
        ) : (
          <>
            <SkeletonText className="w-3xl text-body" />
            <SkeletonText className="w-2xl text-caption" />
          </>
        )}
      </div>
      {onAction ? (
        <Button
          ref={actionRef}
          id={actionId}
          variant="link"
          size="lg"
          className="shrink-0"
          aria-label={actionLabel}
          disabled={disabled}
          loading={pending}
          onClick={onAction}
        >
          {pending && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {actionText}
        </Button>
      ) : (
        <SkeletonButton variant="link" size="lg" className="shrink-0">
          {actionText}
        </SkeletonButton>
      )}
    </li>
  );
}
