import { useEffect, useId, useRef, useState } from "react";

import { Button, Input, Label, RadioGroup, RadioGroupItem } from "@darthcharles/greda";
import { Dices, X } from "@darthcharles/greda/icons";

import { ApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { getLocale, t, useI18n } from "../../i18n";
import type { Menu } from "../../types";
import { mealTypeLabel, mealTypeOrder } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";
import { findScheduledSlot } from "./mealSwaps";
import {
  isAssignmentConflict,
  useMealAssignmentSave,
  useReplacementCandidates,
  useReplacementMenu,
} from "./queries";

type ScheduledSlot = NonNullable<ReturnType<typeof findScheduledSlot>>;

export function replacementSlotLabel({ day, type }: ScheduledSlot) {
  const weekday = dayLabel(day.weekday);
  return {
    day: getLocale() === "es" ? weekday.toLowerCase() : weekday,
    type: mealTypeOrder.some((standardType) => standardType === type)
      ? mealTypeLabel(type).toLowerCase()
      : type,
  };
}

export function replacementTitle(slot: ScheduledSlot) {
  return t("menu.replace.title", replacementSlotLabel(slot));
}

function searchKey(value: string, locale: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLocaleLowerCase(locale);
}

export function ReplaceMealPicker({
  menuId,
  assignmentId,
  initialSlot,
  homeDate,
  close,
  blockDismissal,
  onSaved,
}: {
  menuId: number;
  assignmentId: number;
  initialSlot: ScheduledSlot;
  homeDate?: Date;
  close: () => void;
  blockDismissal: (blocked: boolean) => void;
  onSaved: (menu: Menu) => void;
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
  } = useMealAssignmentSave(menuId);
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState<{ recipeId: number; expectedMealId: number }>();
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
  const eligible = candidates ?? [];
  const searchTerm = searchKey(search.trim(), locale);
  const matches = eligible.filter((recipe) => searchKey(recipe.name, locale).includes(searchTerm));
  const showSearch =
    !missingMenu && !missingSlot && !menuFailed && !candidatesFailed && eligible.length > 0;
  const selected =
    choice && choice.expectedMealId === current?.meal.id
      ? eligible.find((recipe) => recipe.id === choice.recipeId)
      : undefined;
  const canPick = ready && !candidatesFailed && !checkingCandidates && !saving;
  const canConfirm = canPick && !!selected;
  const canRoll = canPick && eligible.length > 0;
  if (choice && canPick && candidates && !selected) {
    setChoice(undefined);
  }

  useEffect(() => {
    if (choice) {
      document
        .getElementById(`${searchId}-recipe-${choice.recipeId}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [choice, searchId]);

  function rollMeal() {
    if (!current || !canRoll || isLocked()) return;
    const pool =
      eligible.length > 1 ? eligible.filter((recipe) => recipe.id !== selected?.id) : eligible;
    const recipe = pool[Math.floor(Math.random() * pool.length)];
    if (!recipe) return;

    if (!matches.includes(recipe)) setSearch("");
    setChoice({ recipeId: recipe.id, expectedMealId: current.meal.id });
    reset();
  }

  async function replaceMeal() {
    if (!current || !selected || !canConfirm || isLocked()) return;
    const assignment = {
      assignment_id: assignmentId,
      expected_meal_id: current.meal.id,
      meal_id: selected.id,
    };
    blockDismissal(true);
    try {
      const confirmed = await mutateAsync({ menuId, locale, unusedMeal: assignment });
      onSaved(confirmed);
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
        : saveError?.message || t("menu.replace.failed");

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
          <Button
            type="button"
            variant="outline"
            className="h-11 w-11 shrink-0 px-0 desktop:w-auto desktop:px-sm"
            disabled={!canRoll && !saving}
            aria-disabled={saving || undefined}
            aria-label={t("menu.replace.lucky")}
            aria-description={t("menu.replace.lucky_description")}
            onClick={rollMeal}
          >
            <Dices aria-hidden="true" />
            <span className="hidden desktop:inline">{t("menu.replace.lucky")}</span>
          </Button>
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
        ) : candidatesFailed ? (
          <div className="space-y-xs">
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
        ) : loadingCandidates ? (
          <p className="m-0 text-body text-muted-foreground" role="status">
            {t("menu.replace.loading")}
          </p>
        ) : eligible.length === 0 ? (
          <p className="m-0 text-body text-muted-foreground" role="status">
            {t("menu.replace.no_eligible_replacement")}
          </p>
        ) : matches.length ? (
          <RadioGroup
            aria-label={t("menu.replace.choices")}
            className="gap-0"
            value={selected ? String(selected.id) : ""}
            disabled={!canPick}
            onValueChange={(value) => {
              searchInput.current?.blur();
              setChoice({ recipeId: Number(value), expectedMealId: current.meal.id });
              reset();
            }}
          >
            {matches.map((recipe, index) => {
              const id = `${searchId}-recipe-${recipe.id}`;
              return (
                <Label
                  key={recipe.id}
                  htmlFor={id}
                  className="flex min-h-11 min-w-0 items-center justify-between gap-sm border-b border-border px-xs py-xs text-body last:border-b-0"
                >
                  <span className="min-w-0 wrap-anywhere">{recipe.name}</span>
                  <RadioGroupItem
                    ref={index === 0 ? firstMatch : undefined}
                    id={id}
                    value={String(recipe.id)}
                    className="shrink-0"
                  />
                </Label>
              );
            })}
          </RadioGroup>
        ) : (
          <p
            ref={noMatch}
            tabIndex={-1}
            className="m-0 text-body text-muted-foreground"
            role="status"
          >
            {t("menu.replace.no_match")}
          </p>
        )}
      </div>

      {!missingMenu && !missingSlot && (
        <div className="grid min-w-0 shrink-0 gap-xs border-t border-border pt-xs">
          {current && !menuFailed && saveError && <Notice>{saveErrorMessage}</Notice>}
          {saving ? (
            <p className="m-0 text-caption text-muted-foreground" role="status">
              {t("menu.replace.saving")}
            </p>
          ) : selected ? (
            <p className="m-0 text-body wrap-anywhere" role="status">
              {t("menu.replace.selected", { name: selected.name })}
            </p>
          ) : null}
          <Button
            type="button"
            className="min-h-11 w-full desktop:w-auto desktop:justify-self-end"
            disabled={!canConfirm && !saving}
            aria-disabled={saving || undefined}
            onClick={() => void replaceMeal()}
          >
            {t("menu.replace.confirm")}
          </Button>
        </div>
      )}
    </div>
  );
}
