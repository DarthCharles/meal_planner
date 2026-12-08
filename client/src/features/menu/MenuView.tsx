import { type ReactNode, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeftRight } from "@darthcharles/greda/icons";

import { useDialog } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import type { Meal, Menu, ScheduledMeal } from "../../types";
import { weekdays } from "../meals/preferredDays";
import { DayCard } from "./DayCard";
import { EditMealPicker, editMealTitle, editSlotLabel } from "./EditMealPicker";
import { findScheduledSlot } from "./mealSwaps";
import { isCurrentMenu, localWeekday, menuDayDate } from "./menuDates";

export function MenuView({
  menu,
  loading,
  header,
  children,
  onOpenMeal,
  selectionEnabled = true,
  isSaving = false,
  setMissingMenuId,
  homeDate,
}: {
  menu: Menu | null;
  loading: boolean;
  header?: ReactNode;
  children?: ReactNode;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled?: boolean;
  isSaving?: boolean;
  setMissingMenuId?: (menuId: number | undefined) => void;
  homeDate?: Date;
}) {
  if (loading)
    return (
      <div className="mt-lg grid grid-cols-1 gap-md tablet:grid-cols-2 wide:grid-cols-3">
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
      </div>
    );
  if (!menu) return null;
  return (
    <WeeklyMenu
      key={menu.id}
      menu={menu}
      header={header}
      onOpenMeal={onOpenMeal}
      selectionEnabled={selectionEnabled}
      isSaving={isSaving}
      setMissingMenuId={setMissingMenuId}
      homeDate={homeDate}
    >
      {children}
    </WeeklyMenu>
  );
}

function WeeklyMenu({
  menu,
  header,
  children,
  onOpenMeal,
  selectionEnabled,
  isSaving,
  setMissingMenuId,
  homeDate,
}: {
  menu: Menu;
  header?: ReactNode;
  children?: ReactNode;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled: boolean;
  isSaving: boolean;
  setMissingMenuId?: (menuId: number | undefined) => void;
  homeDate?: Date;
}) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const [editing, setEditing] = useState(false);
  const [savedEdit, setSavedEdit] = useState<{
    swapped: boolean;
    slot?: NonNullable<ReturnType<typeof findScheduledSlot>>;
  }>();
  const editButton = useRef<HTMLButtonElement>(null);
  const canEdit = selectionEnabled && !isSaving;
  const hasEditableSlot = menu.days.some((day) =>
    day.meals.some((meal) => !!findScheduledSlot(menu, meal.assignment_id)),
  );
  const saveStatus = savedEdit?.swapped
    ? t("menu.swap.saved")
    : savedEdit?.slot
      ? t("menu.replace.saved_slot", {
          ...editSlotLabel(savedEdit.slot),
          name: savedEdit.slot.meal.name,
        })
      : savedEdit && t("menu.replace.saved");

  function finishEditing() {
    setSavedEdit(undefined);
    setEditing(false);
  }

  function getEditControl(meal: ScheduledMeal) {
    const assignmentId = meal.assignment_id;
    if (!editing || assignmentId === undefined) return;
    const slot = findScheduledSlot(menu, assignmentId);
    if (!slot) return;
    return {
      label: editMealTitle(slot),
      disabled: !canEdit,
      open: (button: HTMLButtonElement) => {
        setSavedEdit(undefined);
        openDialog({
          title: () => editMealTitle(slot),
          returnFocus: button,
          restoreScroll: true,
          fullHeight: true,
          scrollBody: true,
          content: ({ close, blockDismissal }) => (
            <EditMealPicker
              menuId={menu.id}
              assignmentId={assignmentId}
              initialSlot={slot}
              homeDate={homeDate}
              close={close}
              blockDismissal={blockDismissal}
              setMissingMenuId={setMissingMenuId}
              onSaved={(confirmed, swapped) =>
                setSavedEdit({ swapped, slot: findScheduledSlot(confirmed, assignmentId) })
              }
            />
          ),
        });
      },
    };
  }

  const now = new Date();
  const today = isCurrentMenu(menu, now) ? localWeekday(now) : undefined;
  const orderedDays = [...menu.days].sort(
    (left, right) => weekdayIndex(left) - weekdayIndex(right),
  );
  return (
    <>
      <div className="mb-sm flex items-center justify-between gap-xs">
        <div className="min-w-0">{header}</div>
        <Button
          ref={editButton}
          type="button"
          variant={editing ? "secondary" : "ghost"}
          className="min-h-11 shrink-0 px-sm"
          aria-pressed={editing}
          disabled={!editing && !selectionEnabled}
          onClick={() => {
            if (editing) finishEditing();
            else setEditing(true);
          }}
        >
          {t("menu.edit.start")}
        </Button>
      </div>
      {children}
      <div role="status" className="sr-only">
        {saveStatus}
      </div>
      <div
        className={`grid grid-cols-1 gap-md tablet:grid-cols-2 wide:grid-cols-3 ${editing ? "pb-[calc(8rem+env(safe-area-inset-bottom))] [&_button]:scroll-mb-[calc(8rem+env(safe-area-inset-bottom))]" : ""}`}
      >
        {orderedDays.map((day) => (
          <DayCard
            day={day}
            date={menuDayDate(menu, day.weekday)}
            onOpenMeal={onOpenMeal}
            getEditControl={getEditControl}
            featured={day.weekday.toLowerCase() === today}
            key={day.id}
          />
        ))}
      </div>
      {editing && (
        <div
          role="group"
          aria-label={t("menu.edit.start")}
          className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card px-md pb-[env(safe-area-inset-bottom)] tablet:px-lg"
        >
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-sm py-xs">
            <div className="min-w-0 text-caption">
              {saveStatus ? (
                <p aria-hidden="true" className="m-0 line-clamp-2 wrap-anywhere">
                  {saveStatus}
                </p>
              ) : hasEditableSlot ? (
                <p className="m-0 flex items-center gap-2xs">
                  <ArrowLeftRight aria-hidden="true" className="size-4 shrink-0" />
                  {t("menu.edit.meal_hint")}
                </p>
              ) : (
                <p className="m-0">{t("menu.edit.no_edits")}</p>
              )}
            </div>
            <Button
              type="button"
              className="min-h-11 shrink-0"
              onClick={(event) => {
                finishEditing();
                if (event.detail === 0) editButton.current?.focus();
              }}
            >
              {t("menu.edit.done")}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function weekdayIndex(day: Menu["days"][number]) {
  return weekdays.findIndex((weekday) => weekday === day.weekday.toLowerCase());
}
