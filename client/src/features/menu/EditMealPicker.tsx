import { useEffect, useId, useRef, useState } from "react";

import { Button, Input, Label, RadioGroup, RadioGroupItem } from "@darthcharles/greda";
import { Dices, X } from "@darthcharles/greda/icons";

import { ApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { getLocale, t, useI18n } from "../../i18n";
import type { MealSwapAssignments, Menu } from "../../types";
import { mealTypeLabel, mealTypeOrder } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";
import { findScheduledSlot, mealSwapAssignments } from "./mealSwaps";
import {
  isAssignmentConflict,
  useMealAssignmentSave,
  useReplacementCandidates,
  useReplacementMenu,
} from "./queries";

type ScheduledSlot = NonNullable<ReturnType<typeof findScheduledSlot>>;
type MealOption = {
  key: string;
  mealId: number;
  name: string;
  swap?: { slot: ScheduledSlot; assignments: MealSwapAssignments };
};

type MealChoice = {
  key: string;
  expectedMealId: number;
  expectedPartnerMealId?: number;
};

export function editSlotLabel({ day, type }: ScheduledSlot) {
  const weekday = dayLabel(day.weekday);
  return {
    day: getLocale() === "es" ? weekday.toLowerCase() : weekday,
    type: mealTypeOrder.some((standardType) => standardType === type)
      ? mealTypeLabel(type).toLowerCase()
      : type,
  };
}

export function editMealTitle(slot: ScheduledSlot) {
  return t("menu.edit.meal_title", editSlotLabel(slot));
}

function searchKey(value: string, locale: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLocaleLowerCase(locale);
}

export function EditMealPicker({
  menuId,
  assignmentId,
  initialSlot,
  homeDate,
  close,
  blockDismissal,
  setMissingMenuId,
  onSaved,
}: {
  menuId: number;
  assignmentId: number;
  initialSlot: ScheduledSlot;
  homeDate?: Date;
  close: () => void;
  blockDismissal: (blocked: boolean) => void;
  setMissingMenuId?: (menuId: number | undefined) => void;
  onSaved: (menu: Menu, swapped: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const searchId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const firstMatch = useRef<HTMLButtonElement>(null);
  const noMatch = useRef<HTMLParagraphElement>(null);
  const {
    data: menu,
    isError: menuFailed,
    error: menuError,
    isFetching: fetchingMenu,
    fetchStatus,
    refetch: reloadMenu,
  } = useReplacementMenu(menuId, homeDate);
  const {
    mutateAsync,
    isPending: saving,
    error: saveError,
    reset,
    isLocked,
  } = useMealAssignmentSave(menuId, setMissingMenuId);
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState<MealChoice>();
  const [choiceChanged, setChoiceChanged] = useState(false);
  const slot = menu && findScheduledSlot(menu, assignmentId);
  const current =
    slot &&
    slot.day.id === initialSlot.day.id &&
    slot.meal.meal_type_id === initialSlot.meal.meal_type_id
      ? slot
      : undefined;
  const ready = !!current && !menuFailed && fetchStatus === "idle";
  const {
    data: candidates,
    isPending: loadingCandidates,
    isFetching: checkingCandidates,
    isError: candidatesFailed,
    error: candidateError,
    refetch: reloadCandidates,
  } = useReplacementCandidates(menuId, assignmentId, ready);
  const missingMenu =
    menu === null ||
    (menuError instanceof ApiError && menuError.status === 404) ||
    (saveError instanceof ApiError && saveError.code === "menu_not_found") ||
    (candidateError instanceof ApiError && candidateError.code === "menu_not_found");
  const missingSlot =
    (!!menu && !menuFailed && !current) ||
    (candidateError instanceof ApiError && candidateError.code === "assignment_not_found");
  const scheduledMeals = menu?.days.flatMap((day) => day.meals) ?? [];
  const scheduledIds = new Set(scheduledMeals.map((meal) => meal.id));
  const swaps: MealOption[] = [];
  if (menu && current) {
    for (const meal of scheduledMeals) {
      const partner = findScheduledSlot(menu, meal.assignment_id);
      if (!partner || meal.assignment_id === undefined) continue;
      const assignments = mealSwapAssignments(menu, assignmentId, meal.assignment_id);
      if (assignments) {
        swaps.push({
          key: `swap-${meal.assignment_id}`,
          mealId: meal.id,
          name: meal.name,
          swap: { slot: partner, assignments },
        });
      }
    }
  }
  const unused: MealOption[] = candidatesFailed
    ? []
    : (candidates ?? [])
        .filter((recipe) => !scheduledIds.has(recipe.id))
        .map((recipe) => ({ key: `recipe-${recipe.id}`, mealId: recipe.id, name: recipe.name }));
  const options = [...unused, ...swaps];
  const searchTerm = searchKey(search.trim(), locale);
  const matches = options.filter((option) => searchKey(option.name, locale).includes(searchTerm));
  const canPick = ready && !missingMenu && !missingSlot && !saving;
  const canReplace = canPick && !candidatesFailed && !loadingCandidates && !checkingCandidates;
  const firstAvailable = matches.find((option) => option.swap || canReplace);
  const showSearch = !missingMenu && !missingSlot && !menuFailed && options.length > 0;
  const selected =
    choice && choice.expectedMealId === current?.meal.id
      ? options.find(
          (option) =>
            option.key === choice.key &&
            option.swap?.assignments[1].expected_meal_id === choice.expectedPartnerMealId,
        )
      : undefined;
  const canConfirm = !!selected && (selected.swap ? canPick : canReplace);
  if (
    choice &&
    canPick &&
    !selected &&
    (choice.expectedPartnerMealId !== undefined || canReplace)
  ) {
    setChoice(undefined);
    setChoiceChanged(true);
  }

  useEffect(() => {
    if (choice) {
      document.getElementById(`${searchId}-${choice.key}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [choice, searchId]);

  function choose(option: MealOption) {
    if (!current || !(option.swap ? canPick : canReplace)) return;
    setChoice({
      key: option.key,
      expectedMealId: current.meal.id,
      expectedPartnerMealId: option.swap?.assignments[1].expected_meal_id,
    });
    setChoiceChanged(false);
    reset();
  }

  function rollMeal() {
    if (!current || !canReplace || isLocked()) return;
    const pool =
      unused.length > 1 ? unused.filter((option) => option.key !== selected?.key) : unused;
    const option = pool[Math.floor(Math.random() * pool.length)];
    if (!option) return;

    if (!matches.includes(option)) setSearch("");
    choose(option);
  }

  async function saveMeal() {
    if (!choice || !selected || !canConfirm || isLocked()) return;
    const variables = selected.swap
      ? { menuId, locale, assignments: selected.swap.assignments }
      : {
          menuId,
          locale,
          unusedMeal: {
            assignment_id: assignmentId,
            expected_meal_id: choice.expectedMealId,
            meal_id: selected.mealId,
          },
        };
    blockDismissal(true);
    try {
      const confirmed = await mutateAsync(variables);
      onSaved(confirmed, !!selected.swap);
      close();
    } catch (error) {
      if (isAssignmentConflict(error)) setChoice(undefined);
    } finally {
      blockDismissal(false);
    }
  }

  const saveErrorMessage =
    saveError instanceof ApiError && saveError.code === "meal_already_scheduled"
      ? t("menu.replace.meal_already_scheduled")
      : isAssignmentConflict(saveError)
        ? t("menu.replace.schedule_changed")
        : saveError?.message || t(selected?.swap ? "menu.swap.failed" : "menu.replace.failed");
  const swapSlot = selected?.swap?.slot;
  const choosingSwap = choice?.expectedPartnerMealId !== undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-xs">
      <p className="m-0 shrink-0 text-caption text-muted-foreground wrap-anywhere">
        {t("menu.replace.current", { name: (current ?? initialSlot).meal.name })}
      </p>
      {showSearch && (
        <div className="flex shrink-0 items-center gap-xs">
          <div className="relative min-w-0 flex-1">
            <Label htmlFor={searchId} className="sr-only">
              {t("menu.replace.search")}
            </Label>
            <Input
              ref={searchInput}
              id={searchId}
              type="search"
              enterKeyHint="search"
              placeholder={t("menu.replace.search")}
              className="min-h-11 w-full min-w-0 bg-card pr-12 text-body md:text-body [&::-webkit-search-cancel-button]:hidden"
              value={search}
              disabled={saving}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                (firstMatch.current ?? noMatch.current)?.focus();
              }}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 right-0 size-11"
                aria-label={t("menu.replace.clear_search")}
                disabled={saving}
                onClick={() => {
                  setSearch("");
                  searchInput.current?.focus();
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
          {unused.length > 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-11 shrink-0 px-0 desktop:w-auto desktop:px-sm"
              disabled={!canReplace && !saving}
              aria-disabled={saving || undefined}
              aria-label={t("menu.replace.lucky")}
              aria-description={t("menu.replace.lucky_description")}
              onClick={rollMeal}
            >
              <Dices aria-hidden="true" />
              <span className="hidden desktop:inline">{t("menu.replace.lucky")}</span>
            </Button>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2xs">
        {missingMenu || missingSlot ? (
          <Notice>
            {t(missingMenu ? "menu.replace.menu_missing" : "menu.replace.slot_missing")}
          </Notice>
        ) : menuFailed ? (
          <div className="space-y-xs">
            <Notice>{t("menu.replace.refresh_failed")}</Notice>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={fetchingMenu}
              onClick={() => void reloadMenu()}
            >
              {t(fetchingMenu ? "menu.screen.retrying" : "common.try_again")}
            </Button>
          </div>
        ) : !current ? (
          <p className="m-0 text-body text-muted-foreground" role="status">
            {t("menu.hero.finding_menu")}
          </p>
        ) : (
          <>
            {candidatesFailed && (
              <div className="mb-xs space-y-xs">
                <Notice>{t("menu.replace.candidates_failed")}</Notice>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={checkingCandidates || saving}
                  onClick={() => void reloadCandidates()}
                >
                  {t(checkingCandidates ? "menu.screen.retrying" : "common.try_again")}
                </Button>
              </div>
            )}
            {loadingCandidates && (
              <p className="m-0 text-caption text-muted-foreground" role="status">
                {t("menu.replace.loading")}
              </p>
            )}
            {matches.length ? (
              <RadioGroup
                aria-label={t("menu.replace.choices")}
                className="gap-0"
                value={selected?.key ?? ""}
                disabled={!canPick}
                onValueChange={(value) => {
                  const option = matches.find(({ key }) => key === value);
                  if (!option) return;
                  searchInput.current?.blur();
                  choose(option);
                }}
              >
                {matches.map((option) => {
                  const id = `${searchId}-${option.key}`;
                  return (
                    <Label
                      key={option.key}
                      htmlFor={id}
                      className="flex min-h-11 min-w-0 items-center justify-between gap-sm border-b border-border px-xs py-xs text-body last:border-b-0"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {option.name}
                        {option.swap && (
                          <span className="block text-caption text-muted-foreground">
                            {t("menu.swap.scheduled", editSlotLabel(option.swap.slot))}
                          </span>
                        )}
                      </span>
                      <RadioGroupItem
                        ref={option === firstAvailable ? firstMatch : undefined}
                        id={id}
                        value={option.key}
                        disabled={!option.swap && !canReplace}
                        className="shrink-0"
                      />
                    </Label>
                  );
                })}
              </RadioGroup>
            ) : options.length > 0 && !loadingCandidates ? (
              <p
                ref={noMatch}
                tabIndex={-1}
                className="m-0 text-body text-muted-foreground"
                role="status"
              >
                {t("menu.replace.no_match")}
              </p>
            ) : !loadingCandidates && !candidatesFailed ? (
              <p className="m-0 text-body text-muted-foreground" role="status">
                {t("menu.edit.no_options")}
              </p>
            ) : null}
          </>
        )}
      </div>

      {!missingMenu && !missingSlot && (
        <div className="grid min-w-0 shrink-0 gap-xs border-t border-border pt-xs">
          {current && !menuFailed && (saveError || choiceChanged) && (
            <Notice>{saveError ? saveErrorMessage : t("menu.replace.schedule_changed")}</Notice>
          )}
          {saving ? (
            <p className="m-0 text-caption text-muted-foreground" role="status">
              {t(choosingSwap ? "menu.swap.saving" : "menu.replace.saving")}
            </p>
          ) : selected ? (
            <p className="m-0 text-body wrap-anywhere" role="status">
              {swapSlot && current
                ? t("menu.swap.prompt", {
                    name: selected.name,
                    from: t("menu.swap.slot", editSlotLabel(swapSlot)),
                    current: current.meal.name,
                    to: t("menu.swap.slot", editSlotLabel(current)),
                  })
                : t("menu.replace.selected", { name: selected.name })}
            </p>
          ) : null}
          <Button
            type="button"
            className="min-h-11 w-full desktop:w-auto desktop:justify-self-end"
            disabled={!canConfirm && !saving}
            aria-disabled={saving || undefined}
            onClick={() => void saveMeal()}
          >
            {t(choosingSwap ? "menu.swap.confirm" : "menu.replace.confirm")}
          </Button>
        </div>
      )}
    </div>
  );
}
