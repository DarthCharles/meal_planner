import { useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "../../i18n";
import type { Meal, Menu, ScheduledMeal } from "../../types";
import { dayLabel, weekdays } from "../meals/preferredDays";
import { DayCard } from "./DayCard";
import { mealSwapAssignments, swapPartners, swapSchedule } from "./mealSwaps";
import { isCurrentMenu, localWeekday, menuDayDate } from "./menuDates";
import type { useSwapMenuMeals } from "./queries";

type SwapControls = Pick<
  ReturnType<typeof useSwapMenuMeals>,
  "submitSwap" | "reset" | "isSaving" | "destinationId" | "feedback"
>;

export function MenuView({
  menu,
  loading,
  onOpenMeal,
  selectionEnabled = true,
  swap,
}: {
  menu: Menu | null;
  loading: boolean;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled?: boolean;
  swap?: SwapControls;
}) {
  if (loading)
    return (
      <div className="mt-lg grid grid-cols-1 gap-md tablet:grid-cols-2 wide:grid-cols-3">
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
        <div className="h-[330px] animate-shimmer rounded-[20px] bg-skeleton bg-size-[200%_100%]"></div>
      </div>
    );
  if (!menu || !swap) return null;
  return (
    <WeeklyMenu
      key={menu.id}
      menu={menu}
      onOpenMeal={onOpenMeal}
      selectionEnabled={selectionEnabled}
      swap={swap}
    />
  );
}

function WeeklyMenu({
  menu,
  onOpenMeal,
  selectionEnabled,
  swap,
}: {
  menu: Menu;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled: boolean;
  swap: SwapControls;
}) {
  const { t } = useI18n();
  const { submitSwap, reset, isSaving, destinationId, feedback } = swap;
  const [selection, setSelection] = useState<{
    assignmentId: number;
    mealId: number;
    schedule: string;
  }>();
  const [canceledId, setCanceledId] = useState<number>();
  const sourceButton = useRef<HTMLButtonElement | null>(null);
  const schedule = useMemo(() => swapSchedule(menu.days), [menu.days]);
  const partners = useMemo(() => swapPartners(menu), [menu]);
  const activeSelection =
    selectionEnabled && !isSaving && selection?.schedule === schedule ? selection : undefined;

  useEffect(() => {
    if (selection && !activeSelection) setSelection(undefined);
  }, [selection, activeSelection]);

  useEffect(() => {
    const assignmentId = activeSelection?.assignmentId;
    if (assignmentId === undefined) return;
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      cancelSelection(assignmentId);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [activeSelection]);

  function cancelSelection(assignmentId: number) {
    sourceButton.current?.focus();
    setSelection(undefined);
    setCanceledId(assignmentId);
  }

  function selectMeal(meal: ScheduledMeal, button: HTMLButtonElement) {
    const assignmentId = meal.assignment_id;
    if (assignmentId === undefined || !selectionEnabled || isSaving) return;
    if (!activeSelection) {
      if (!partners.has(assignmentId)) return;
      sourceButton.current = button;
      setSelection({ assignmentId, mealId: meal.id, schedule });
      setCanceledId(undefined);
      reset();
      return;
    }
    if (activeSelection.assignmentId === assignmentId) {
      cancelSelection(assignmentId);
      return;
    }
    const assignments = mealSwapAssignments(menu, activeSelection.assignmentId, assignmentId);
    if (assignments?.[0].expected_meal_id === activeSelection.mealId && submitSwap(assignments)) {
      setSelection(undefined);
    }
  }

  const hasFeedbackRow =
    destinationId !== undefined &&
    menu.days.some((day) => day.meals.some((meal) => meal.assignment_id === destinationId));

  function getSwapControl(meal: ScheduledMeal, weekday: string) {
    const id = meal.assignment_id;
    const selected = id !== undefined && id === activeSelection?.assignmentId;
    const isDestination =
      !!activeSelection &&
      id !== undefined &&
      !!partners.get(activeSelection.assignmentId)?.has(id);
    const hasPartner = id !== undefined && partners.has(id);
    let rowFeedback;
    if (selected) {
      rowFeedback = t("menu.swap.prompt", { name: meal.name, day: dayLabel(weekday) });
    } else if (id !== undefined) {
      if (id === canceledId) rowFeedback = t("menu.swap.canceled");
      if (id === destinationId && feedback) rowFeedback = feedback;
    }
    return {
      selected,
      isDestination,
      available:
        hasPartner &&
        selectionEnabled &&
        !isSaving &&
        (!activeSelection || selected || isDestination),
      onSwap: hasPartner ? (button: HTMLButtonElement) => selectMeal(meal, button) : undefined,
      feedback: rowFeedback,
    };
  }

  const now = new Date();
  const today = isCurrentMenu(menu, now) ? localWeekday(now) : undefined;
  const orderedDays = [...menu.days].sort(
    (left, right) => weekdayIndex(left) - weekdayIndex(right),
  );
  return (
    <div>
      <div role="status" className="text-label text-secondary">
        {!hasFeedbackRow && feedback && <p className="my-xs">{feedback}</p>}
      </div>
      <div className="grid grid-cols-1 gap-md tablet:grid-cols-2 wide:grid-cols-3">
        {orderedDays.map((day) => (
          <DayCard
            day={day}
            date={menuDayDate(menu, day.weekday)}
            onOpenMeal={onOpenMeal}
            getSwapControl={getSwapControl}
            featured={day.weekday.toLowerCase() === today}
            key={day.id}
          />
        ))}
      </div>
    </div>
  );
}

function weekdayIndex(day: Menu["days"][number]) {
  return weekdays.findIndex((weekday) => weekday === day.weekday.toLowerCase());
}
