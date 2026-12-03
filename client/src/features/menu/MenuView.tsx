import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { GripVertical, Replace } from "@darthcharles/greda/icons";
import { Accessibility, Feedback, PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";
import { type DragDropManager, DragDropProvider } from "@dnd-kit/react";

import { useDialog } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import type { Meal, Menu, ScheduledMeal } from "../../types";
import { dayLabel, weekdays } from "../meals/preferredDays";
import { DayCard } from "./DayCard";
import { findScheduledSlot, mealSwapAssignments, swapPartners, swapSchedule } from "./mealSwaps";
import { isCurrentMenu, localWeekday, menuDayDate } from "./menuDates";
import type { useSwapMenuMeals } from "./queries";
import { ReplaceMealPicker, replacementSlotLabel, replacementTitle } from "./ReplaceMealPicker";

type SwapControls = Pick<
  ReturnType<typeof useSwapMenuMeals>,
  "submitSwap" | "reset" | "isSaving" | "destinationId" | "feedback" | "hasSaveError"
>;

type SwapSource = { assignmentId: number; mealId: number; schedule: string };

const swapSensors = [
  PointerSensor.configure({
    activationConstraints: [new PointerActivationConstraints.Distance({ value: 8 })],
  }),
];

export function MenuView({
  menu,
  loading,
  header,
  children,
  onOpenMeal,
  selectionEnabled = true,
  swap,
  homeDate,
}: {
  menu: Menu | null;
  loading: boolean;
  header?: ReactNode;
  children?: ReactNode;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled?: boolean;
  swap?: SwapControls;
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
  if (!menu || !swap) return null;
  return (
    <WeeklyMenu
      key={menu.id}
      menu={menu}
      header={header}
      onOpenMeal={onOpenMeal}
      selectionEnabled={selectionEnabled}
      swap={swap}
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
  swap,
  homeDate,
}: {
  menu: Menu;
  header?: ReactNode;
  children?: ReactNode;
  onOpenMeal: (meal: Meal) => void;
  selectionEnabled: boolean;
  swap: SwapControls;
  homeDate?: Date;
}) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const { submitSwap, reset, isSaving, destinationId, feedback, hasSaveError } = swap;
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState<SwapSource>();
  const [drag, setDrag] = useState<SwapSource & { manager: DragDropManager }>();
  const [canceledId, setCanceledId] = useState<number>();
  const [replacementFeedback, setReplacementFeedback] = useState<{
    slot?: NonNullable<ReturnType<typeof findScheduledSlot>>;
  }>();
  const sourceButton = useRef<HTMLButtonElement | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const schedule = useMemo(() => swapSchedule(menu.days), [menu.days]);
  const partners = useMemo(() => swapPartners(menu), [menu]);
  const canEditAssignments = editing && selectionEnabled && !isSaving;
  const activeSelection =
    canEditAssignments && selection?.schedule === schedule ? selection : undefined;
  const activeDrag = canEditAssignments && drag?.schedule === schedule ? drag : undefined;
  useEffect(() => {
    if (selection && !activeSelection) setSelection(undefined);
  }, [selection, activeSelection]);

  useLayoutEffect(() => {
    if (drag && !activeDrag && drag.manager.dragOperation.status.dragging) {
      drag.manager.actions.stop({ canceled: true });
    }
  }, [drag, activeDrag]);

  useEffect(() => {
    const assignmentId = activeSelection?.assignmentId;
    if (assignmentId === undefined) return;
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
      )
        return;
      event.preventDefault();
      cancelSelection(assignmentId);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [activeSelection]);

  function cancelSelection(assignmentId: number, preventScroll = false) {
    sourceButton.current?.focus({ preventScroll });
    setSelection(undefined);
    setCanceledId(assignmentId);
  }

  function finishEditing() {
    setReplacementFeedback(undefined);
    setEditing(false);
    setSelection(undefined);
    setCanceledId(undefined);
  }

  function submitPair(source: SwapSource, destinationId: number) {
    if (!canEditAssignments || source.schedule !== schedule) return;
    const assignments = mealSwapAssignments(menu, source.assignmentId, destinationId);
    if (assignments?.[0].expected_meal_id === source.mealId && submitSwap(assignments)) {
      setSelection(undefined);
      return true;
    }
  }

  function selectMeal(meal: ScheduledMeal, button: HTMLButtonElement) {
    const assignmentId = meal.assignment_id;
    if (assignmentId === undefined || !canEditAssignments || activeDrag) return;
    if (!activeSelection) {
      if (!partners.has(assignmentId)) return;
      sourceButton.current = button;
      setSelection({ assignmentId, mealId: meal.id, schedule });
      setCanceledId(undefined);
      setReplacementFeedback(undefined);
      reset();
      return;
    }
    if (activeSelection.assignmentId === assignmentId) {
      cancelSelection(assignmentId);
      return;
    }
    submitPair(activeSelection, assignmentId);
  }

  const hasFeedbackRow =
    destinationId !== undefined &&
    menu.days.some((day) => day.meals.some((meal) => meal.assignment_id === destinationId));
  const sourceDay =
    activeSelection &&
    menu.days.find((day) =>
      day.meals.some((meal) => meal.assignment_id === activeSelection.assignmentId),
    );
  const sourceMeal = sourceDay?.meals.find(
    (meal) => meal.assignment_id === activeSelection?.assignmentId,
  );
  const selectedMeal =
    sourceDay && sourceMeal
      ? { name: sourceMeal.name, day: dayLabel(sourceDay.weekday) }
      : undefined;
  const replacementStatus = replacementFeedback?.slot
    ? t("menu.replace.saved_slot", {
        ...replacementSlotLabel(replacementFeedback.slot),
        name: replacementFeedback.slot.meal.name,
      })
    : replacementFeedback && t("menu.replace.saved");
  const editStatus = activeDrag
    ? t("menu.swap.drag_prompt")
    : ((hasSaveError ? t("menu.swap.failed") : feedback) ??
      replacementStatus ??
      (canceledId !== undefined ? t("menu.swap.canceled") : undefined));
  const hasReplaceableSlot = menu.days.some((day) =>
    day.meals.some((meal) => !!findScheduledSlot(menu, meal.assignment_id)),
  );

  function getReplaceControl(meal: ScheduledMeal) {
    const assignmentId = meal.assignment_id;
    if (!editing || assignmentId === undefined) return;
    const slot = findScheduledSlot(menu, assignmentId);
    if (!slot) return;
    return {
      label: replacementTitle(slot),
      disabled: !canEditAssignments || !!activeDrag,
      open: (button: HTMLButtonElement) => {
        setSelection(undefined);
        setCanceledId(undefined);
        setReplacementFeedback(undefined);
        reset();
        openDialog({
          title: () => replacementTitle(slot),
          returnFocus: button,
          restoreScroll: true,
          fitVisualViewport: true,
          fullHeight: true,
          scrollBody: true,
          content: ({ close, blockDismissal, keyboardVisible }) => (
            <ReplaceMealPicker
              menuId={menu.id}
              assignmentId={assignmentId}
              initialSlot={slot}
              homeDate={homeDate}
              close={close}
              blockDismissal={blockDismissal}
              compact={keyboardVisible}
              onSaved={(confirmed) =>
                setReplacementFeedback({ slot: findScheduledSlot(confirmed, assignmentId) })
              }
            />
          ),
        });
      },
    };
  }

  function getSwapControl(meal: ScheduledMeal) {
    const id = meal.assignment_id;
    const selected = id !== undefined && id === activeSelection?.assignmentId;
    const isDestination =
      !!activeSelection &&
      id !== undefined &&
      !!partners.get(activeSelection.assignmentId)?.has(id);
    const dragDestination =
      !!activeDrag && id !== undefined && !!partners.get(activeDrag.assignmentId)?.has(id);
    const hasPartner = id !== undefined && partners.has(id);
    let rowFeedback;
    if (selected && selectedMeal) {
      rowFeedback = t("menu.swap.prompt", selectedMeal);
    } else if (id !== undefined) {
      if (id === canceledId) rowFeedback = t("menu.swap.canceled");
      if (id === destinationId && feedback) rowFeedback = feedback;
    }
    return {
      selected,
      isDestination,
      dragDestination,
      available:
        hasPartner && canEditAssignments && (!activeSelection || selected || isDestination),
      onSwap:
        editing && hasPartner ? (button: HTMLButtonElement) => selectMeal(meal, button) : undefined,
      feedback: rowFeedback,
      showFeedback: hasSaveError && !selected && id === destinationId,
    };
  }

  const now = new Date();
  const today = isCurrentMenu(menu, now) ? localWeekday(now) : undefined;
  const orderedDays = [...menu.days].sort(
    (left, right) => weekdayIndex(left) - weekdayIndex(right),
  );
  return (
    <DragDropProvider
      sensors={swapSensors}
      plugins={(defaults) => [
        ...defaults.filter((plugin) => plugin !== Accessibility && plugin !== Feedback),
        Feedback.configure({ dropAnimation: null }),
      ]}
      onDragStart={({ operation: { source } }, manager) => {
        if (
          !canEditAssignments ||
          typeof source?.id !== "number" ||
          typeof source.data.mealId !== "number"
        )
          return;
        setDrag({ assignmentId: source.id, mealId: source.data.mealId, schedule, manager });
        setSelection(undefined);
        setCanceledId(undefined);
        setReplacementFeedback(undefined);
        reset();
      }}
      onDragEnd={({ canceled, operation: { source }, nativeEvent }, manager) => {
        setDrag(undefined);
        if (!activeDrag || activeDrag.assignmentId !== source?.id) return;
        if (!canceled && nativeEvent instanceof PointerEvent) {
          // Hover detection can trail a final pointer move. Hit-test the release itself.
          const hit = document.elementFromPoint(nativeEvent.clientX, nativeEvent.clientY);
          const target = [...manager.registry.droppables].find(
            (row) => !row.disabled && row.element?.contains(hit),
          );
          if (typeof target?.id === "number" && submitPair(activeDrag, target.id)) return;
        }
        setCanceledId(activeDrag.assignmentId);
      }}
    >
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
      <div role="status" className={hasSaveError ? "text-label text-secondary" : "sr-only"}>
        {!hasFeedbackRow && feedback && <p className="my-xs">{feedback}</p>}
      </div>
      <div role="status" className="sr-only">
        {activeDrag ? t("menu.swap.drag_prompt") : replacementStatus}
      </div>
      <div
        className={`grid grid-cols-1 gap-md tablet:grid-cols-2 wide:grid-cols-3 ${editing ? "pb-[calc(8rem+env(safe-area-inset-bottom))] [&_button]:scroll-mb-[calc(8rem+env(safe-area-inset-bottom))]" : ""}`}
      >
        {orderedDays.map((day) => (
          <DayCard
            day={day}
            date={menuDayDate(menu, day.weekday)}
            onOpenMeal={onOpenMeal}
            getSwapControl={getSwapControl}
            getReplaceControl={getReplaceControl}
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
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-md gap-y-2xs py-xs">
            <div className="min-w-0 basis-full text-caption tablet:flex-1">
              {selectedMeal ? (
                <>
                  <p className="m-0">{t("menu.swap.choose_target")}</p>
                  <p aria-hidden="true" className="m-0 truncate text-muted-foreground">
                    {t("menu.swap.selected", selectedMeal)}
                  </p>
                </>
              ) : (
                <>
                  {!isSaving && !activeDrag && hasReplaceableSlot && (
                    <div className="flex flex-wrap gap-x-md gap-y-3xs">
                      {partners.size > 0 && (
                        <span className="inline-flex items-center gap-2xs">
                          <GripVertical aria-hidden="true" className="size-4 shrink-0" />
                          {t("menu.edit.swap_hint")}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-2xs">
                        <Replace aria-hidden="true" className="size-4 shrink-0" />
                        {t("menu.edit.replace_hint")}
                      </span>
                    </div>
                  )}
                  {editStatus ? (
                    <p aria-hidden="true" className="m-0 line-clamp-2 wrap-anywhere">
                      {editStatus}
                    </p>
                  ) : hasReplaceableSlot ? (
                    <p className="m-0 text-muted-foreground">
                      {t("menu.edit.autosave")}
                      {partners.size === 0 && <> {t("menu.edit.no_swaps")}</>}
                    </p>
                  ) : (
                    <p className="m-0">{t("menu.edit.no_edits")}</p>
                  )}
                </>
              )}
            </div>
            <div className="ml-auto flex shrink-0 gap-xs">
              {activeSelection && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={(event) =>
                    cancelSelection(activeSelection.assignmentId, event.detail !== 0)
                  }
                >
                  {t("common.cancel")}
                </Button>
              )}
              <Button
                type="button"
                className="min-h-11"
                onClick={(event) => {
                  finishEditing();
                  if (event.detail === 0) editButton.current?.focus();
                }}
              >
                {t("menu.edit.done")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </DragDropProvider>
  );
}

function weekdayIndex(day: Menu["days"][number]) {
  return weekdays.findIndex((weekday) => weekday === day.weekday.toLowerCase());
}
