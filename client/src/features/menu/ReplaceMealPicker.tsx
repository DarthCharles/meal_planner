import { useId, useRef, useState } from "react";

import { Button, Input, Label, RadioGroup, RadioGroupItem } from "@darthcharles/greda";
import { X } from "@darthcharles/greda/icons";

import { ApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { getLocale, t, useI18n } from "../../i18n";
import type { Menu } from "../../types";
import { mealTypeLabel, mealTypeOrder } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";
import { useMeals } from "../meals/queries";
import { canReceiveMeal, findScheduledSlot } from "./mealSwaps";
import { isAssignmentConflict, useMealAssignmentSave, useReplacementMenu } from "./queries";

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
  compact,
  onSaved,
}: {
  menuId: number;
  assignmentId: number;
  initialSlot: ScheduledSlot;
  homeDate?: Date;
  close: () => void;
  blockDismissal: (blocked: boolean) => void;
  compact: boolean;
  onSaved: (menu: Menu) => void;
}) {
  const { locale, t } = useI18n();
  const searchId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const firstMatch = useRef<HTMLButtonElement>(null);
  const noMatch = useRef<HTMLParagraphElement>(null);
  const {
    data: recipes,
    isPending: loadingRecipes,
    isError: recipesFailed,
    isFetching: fetchingRecipes,
    refetch: reloadRecipes,
  } = useMeals();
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
  const missingMenu =
    menu === null ||
    (menuError instanceof ApiError && menuError.status === 404) ||
    (saveError instanceof ApiError && saveError.code === "menu_not_found");
  const missingSlot = !!menu && !menuFailed && !current;
  const ready = !!current && !menuFailed && fetchStatus === "idle";
  const eligible = current
    ? (recipes ?? []).filter(
        (recipe) => recipe.id !== current.meal.id && canReceiveMeal(recipe, current),
      )
    : [];
  const searchTerm = searchKey(search.trim(), locale);
  const matches = eligible.filter((recipe) => searchKey(recipe.name, locale).includes(searchTerm));
  const selected =
    choice && choice.expectedMealId === current?.meal.id
      ? eligible.find((recipe) => recipe.id === choice.recipeId)
      : undefined;
  const canConfirm = ready && !recipesFailed && !saving && !!selected;
  if (choice && ready && recipes && !recipesFailed && !saving && !selected) {
    setChoice(undefined);
  }

  async function replaceMeal() {
    if (!canConfirm || !current || !selected || isLocked()) return;
    blockDismissal(true);
    try {
      const confirmed = await mutateAsync({
        menuId,
        locale,
        assignments: [
          {
            assignment_id: assignmentId,
            expected_meal_id: current.meal.id,
            meal_id: selected.id,
          },
        ],
      });
      onSaved(confirmed);
      close();
    } catch (error) {
      if (isAssignmentConflict(error)) setChoice(undefined);
    } finally {
      blockDismissal(false);
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-xs">
      <div
        data-dialog-scroll-body
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2xs"
      >
        <div className={`grid ${compact ? "gap-xs" : "gap-md"}`}>
          <div
            className={`rounded-xl bg-muted ${compact ? "flex items-baseline gap-xs px-xs py-2xs" : "px-sm py-xs"}`}
          >
            <p className="m-0 shrink-0 text-label text-muted-foreground">
              {t("menu.replace.current")}
            </p>
            <p
              className={`m-0 min-w-0 ${compact ? "truncate text-caption" : "text-body wrap-anywhere"}`}
            >
              {(current ?? initialSlot).meal.name}
            </p>
          </div>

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
              {recipesFailed ? (
                <div className="space-y-xs">
                  <Notice>{t("menu.replace.load_failed")}</Notice>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={fetchingRecipes || saving}
                    onClick={() => void reloadRecipes()}
                  >
                    {t(fetchingRecipes ? "menu.screen.retrying" : "common.try_again")}
                  </Button>
                </div>
              ) : loadingRecipes ? (
                <p className="m-0 text-body text-muted-foreground" role="status">
                  {t("menu.replace.loading")}
                </p>
              ) : eligible.length === 0 ? (
                <p className="m-0 text-body text-muted-foreground" role="status">
                  {t("menu.replace.empty")}
                </p>
              ) : (
                <div className="grid min-w-0 gap-xs">
                  <Label htmlFor={searchId} className="text-label">
                    {t("menu.replace.search")}
                  </Label>
                  <div className="relative">
                    <Input
                      ref={searchInput}
                      id={searchId}
                      type="search"
                      enterKeyHint="search"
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
                  {matches.length ? (
                    <RadioGroup
                      aria-label={t("menu.replace.choices")}
                      className="gap-0 rounded-xl border border-border"
                      value={selected ? String(selected.id) : ""}
                      disabled={saving}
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
                            className="flex min-h-11 min-w-0 items-center gap-xs border-b border-border px-sm py-xs text-body last:border-b-0"
                          >
                            <RadioGroupItem
                              ref={index === 0 ? firstMatch : undefined}
                              id={id}
                              value={String(recipe.id)}
                              className="shrink-0"
                            />
                            <span className="min-w-0 wrap-anywhere">{recipe.name}</span>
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
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid shrink-0 gap-2xs border-t border-border pt-xs">
        {current && !menuFailed && !missingMenu && saveError && (
          <Notice>
            {isAssignmentConflict(saveError)
              ? t("menu.replace.schedule_changed")
              : saveError.message || t("menu.replace.failed")}
          </Notice>
        )}
        {saving ? (
          <p className="m-0 text-caption text-muted-foreground" role="status">
            {t("menu.replace.saving")}
          </p>
        ) : selected ? (
          <p className="m-0 truncate text-caption" role="status">
            {t("menu.replace.selected", { name: selected.name })}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-xs">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={saving}
            onClick={close}
          >
            {t("common.cancel")}
          </Button>
          {!missingMenu && !missingSlot && (
            <Button
              type="button"
              className="min-h-11"
              disabled={!canConfirm && !saving}
              aria-disabled={saving || undefined}
              onClick={() => void replaceMeal()}
            >
              {t("menu.replace.confirm")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
