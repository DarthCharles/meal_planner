import { useEffect, useId, useRef, useState } from "react";

import { Button, Input, Label, RadioGroup, RadioGroupItem } from "@darthcharles/greda";
import { Dices, X } from "@darthcharles/greda/icons";

import type { Menu, SlotSwap } from "@api/types";

import { isApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { getLocale, t, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { mealTypeLabel } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";
import { slotConflictCodes, useEditedMenu, useSlotChange, useSlotOptions } from "./queries";
import { findSlot, type ScheduledSlot } from "./slots";

type MealOption = { key: string; mealId: string; name: string; swap?: SlotSwap };

type MealChoice = {
  key: string;
  expectedMealId: string;
  expectedPartnerMealId?: string;
};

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

function searchKey(value: string, locale: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLocaleLowerCase(locale);
}

export function EditMealPicker({
  menuId,
  slotId,
  initialSlot,
  today,
  close,
  blockDismissal,
  setMissingMenuId,
  onSaved,
}: {
  menuId: string;
  slotId: string;
  initialSlot: ScheduledSlot;
  today?: string;
  close: () => void;
  blockDismissal: (blocked: boolean) => void;
  setMissingMenuId?: (menuId: string | undefined) => void;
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
  } = useEditedMenu(menuId, today);
  const {
    mutateAsync,
    isPending: saving,
    error: saveError,
    reset,
    isLocked,
  } = useSlotChange(menuId, setMissingMenuId);
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState<MealChoice>();
  const [choiceChanged, setChoiceChanged] = useState(false);
  const found = menu ? findSlot(menu, slotId) : undefined;
  const current = found && found.day.weekday === initialSlot.day.weekday ? found : undefined;
  const ready = !!current && !menuFailed && fetchStatus === "idle";
  const {
    data: slotOptions,
    isPending: loadingOptions,
    isFetching: checkingOptions,
    isError: optionsFailed,
    error: optionsError,
    refetch: reloadOptions,
  } = useSlotOptions(menuId, slotId, ready);
  const missingMenu =
    menu === null ||
    isApiError(menuError, "menu_not_found") ||
    isApiError(saveError, "menu_not_found") ||
    isApiError(optionsError, "menu_not_found");
  const missingSlot =
    (!!menu && !menuFailed && !current) ||
    isApiError(optionsError, "slot_not_found") ||
    isApiError(saveError, "slot_not_found");
  const usable = !optionsFailed && !checkingOptions && slotOptions?.slot_id === slotId;
  const unused: MealOption[] = usable
    ? slotOptions.replacements.map((meal) => ({
        key: `meal-${meal.id}`,
        mealId: meal.id,
        name: meal.name,
      }))
    : [];
  const swaps: MealOption[] = usable
    ? slotOptions.swaps.map((swap) => ({
        key: `swap-${swap.slot_id}`,
        mealId: swap.meal.id,
        name: swap.meal.name,
        swap,
      }))
    : [];
  const options = [...unused, ...swaps];
  const searchTerm = searchKey(search.trim(), locale);
  const matches = options.filter((option) => searchKey(option.name, locale).includes(searchTerm));
  const canPick = ready && !missingMenu && !missingSlot && !saving && usable;
  const firstAvailable = canPick ? matches[0] : undefined;
  const showSearch = !missingMenu && !missingSlot && !menuFailed && options.length > 0;
  const selected =
    choice && choice.expectedMealId === current?.slot.meal.id
      ? options.find(
          (option) =>
            option.key === choice.key && option.swap?.meal.id === choice.expectedPartnerMealId,
        )
      : undefined;
  const canConfirm = !!selected && canPick;
  if (choice && canPick && !selected) {
    setChoice(undefined);
    setChoiceChanged(true);
  }

  useEffect(() => {
    if (choice) {
      document.getElementById(`${searchId}-${choice.key}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [choice, searchId]);

  function choose(option: MealOption) {
    if (!current || !canPick) return;
    setChoice({
      key: option.key,
      expectedMealId: current.slot.meal.id,
      expectedPartnerMealId: option.swap?.meal.id,
    });
    setChoiceChanged(false);
    reset();
  }

  function rollMeal() {
    if (!current || !canPick || isLocked()) return;
    const pool =
      unused.length > 1 ? unused.filter((option) => option.key !== selected?.key) : unused;
    const option = pool[Math.floor(Math.random() * pool.length)];
    if (!option) return;

    if (!matches.includes(option)) setSearch("");
    choose(option);
  }

  async function saveMeal() {
    if (!choice || !selected || !canConfirm || isLocked()) return;
    const change = selected.swap
      ? {
          kind: "swap" as const,
          payload: {
            a: { slot_id: slotId, expected_meal_id: choice.expectedMealId },
            b: { slot_id: selected.swap.slot_id, expected_meal_id: selected.swap.meal.id },
          },
        }
      : {
          kind: "replace" as const,
          slotId,
          payload: { expected_meal_id: choice.expectedMealId, meal_id: selected.mealId },
        };
    blockDismissal(true);
    try {
      const confirmed = await mutateAsync(change);
      onSaved(confirmed, !!selected.swap);
      close();
    } catch (error) {
      if (isApiError(error, ...slotConflictCodes)) setChoice(undefined);
    } finally {
      blockDismissal(false);
    }
  }

  const saveErrorMessage = errorMessage(saveError);
  const swapSlot = selected?.swap;
  const choosingSwap = choice?.expectedPartnerMealId !== undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-xs">
      <p className="m-0 shrink-0 text-caption text-muted-foreground wrap-anywhere">
        {t("menu.replace.current", { name: (current ?? initialSlot).slot.meal.name })}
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
              disabled={!canPick && !saving}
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
            {optionsFailed && (
              <div className="mb-xs space-y-xs">
                <Notice>{errorMessage(optionsError)}</Notice>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={checkingOptions || saving}
                  onClick={() => void reloadOptions()}
                >
                  {t(checkingOptions ? "menu.screen.retrying" : "common.try_again")}
                </Button>
              </div>
            )}
            {loadingOptions && !optionsFailed && (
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
                      className="flex min-h-11 min-w-0 items-center justify-between gap-sm border-b border-primary px-xs py-xs text-body last:border-b-0"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {option.name}
                        {option.swap && (
                          <span className="block text-caption text-muted-foreground">
                            {t("menu.swap.scheduled", editSlotLabel(option.swap))}
                          </span>
                        )}
                      </span>
                      <RadioGroupItem
                        ref={option === firstAvailable ? firstMatch : undefined}
                        id={id}
                        value={option.key}
                        disabled={!canPick}
                        className="shrink-0"
                      />
                    </Label>
                  );
                })}
              </RadioGroup>
            ) : options.length > 0 ? (
              <p
                ref={noMatch}
                tabIndex={-1}
                className="m-0 text-body text-muted-foreground"
                role="status"
              >
                {t("menu.replace.no_match")}
              </p>
            ) : usable ? (
              <p className="m-0 text-body text-muted-foreground" role="status">
                {t("menu.edit.no_options")}
              </p>
            ) : null}
          </>
        )}
      </div>

      {!missingMenu && !missingSlot && (
        <div className="grid min-w-0 shrink-0 gap-xs border-t border-primary pt-xs">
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
                    current: current.slot.meal.name,
                    to: t(
                      "menu.swap.slot",
                      editSlotLabel({
                        weekday: current.day.weekday,
                        meal_type: current.slot.meal_type,
                      }),
                    ),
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
