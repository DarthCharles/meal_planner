import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { GripVertical } from "@darthcharles/greda/icons";
import { pointerIntersection } from "@dnd-kit/collision";
import { useDraggable, useDroppable } from "@dnd-kit/react";

import { useI18n } from "../../i18n";
import type { Meal, ScheduledMeal } from "../../types";
import { MealRow } from "../meals/MealRow";
import { mealTypeLabel } from "../meals/mealTypes";
import { dayLabel } from "../meals/preferredDays";

export function ScheduledMealRow({
  meal,
  weekday,
  onOpen,
  onSwap,
  available,
  selected,
  isDestination,
  dragDestination,
  feedback,
  showFeedback,
}: {
  meal: ScheduledMeal;
  weekday: string;
  onOpen: (meal: Meal) => void;
  onSwap?: (button: HTMLButtonElement) => void;
  available: boolean;
  selected: boolean;
  isDestination: boolean;
  dragDestination: boolean;
  feedback?: string;
  showFeedback: boolean;
}) {
  const { t } = useI18n();
  const slot = {
    name: meal.name,
    day: dayLabel(weekday),
    type: mealTypeLabel(typeof meal.meal_type === "string" ? meal.meal_type.trim() : ""),
  };
  const swapTarget =
    isDestination && onSwap ? { label: t("menu.swap.target", slot), onSelect: onSwap } : undefined;
  const recipeButton = useRef<HTMLButtonElement>(null);
  const swapButton = useRef<HTMLButtonElement | null>(null);
  const [handleFocused, setHandleFocused] = useState(false);
  const fallbackId = useId();
  const id = onSwap ? (meal.assignment_id ?? fallbackId) : fallbackId;
  const {
    ref: dragRef,
    handleRef,
    isDragSource,
  } = useDraggable({
    id,
    disabled: !available,
    data: { mealId: meal.id },
  });
  const { ref: dropRef, isDropTarget } = useDroppable({
    id,
    disabled: !dragDestination,
    collisionDetector: pointerIntersection,
  });
  const rowRef = useCallback(
    (element: HTMLDivElement | null) => {
      dragRef(element);
      dropRef(element);
    },
    [dragRef, dropRef],
  );
  const buttonRef = useCallback(
    (element: HTMLButtonElement | null) => {
      swapButton.current = element;
      handleRef(element);
    },
    [handleRef],
  );

  const treatment = isDragSource
    ? "bg-card shadow-lg"
    : selected || (dragDestination && isDropTarget)
      ? "outline-1 outline-action"
      : dragDestination
        ? "outline-1 outline-dashed outline-border"
        : isDestination
          ? "outline-1 outline-dashed outline-action"
          : "";

  useLayoutEffect(() => {
    if (!available && document.activeElement === swapButton.current) {
      recipeButton.current?.focus({ preventScroll: true });
    }
  }, [available]);

  return (
    <div className="min-w-0">
      <div className={`rounded-xl ${isDragSource ? "bg-accent/40" : ""}`}>
        <div ref={rowRef} className={`flex min-w-0 items-center rounded-xl ${treatment}`}>
          {(onSwap || handleFocused) && (
            <Button
              ref={buttonRef}
              type="button"
              variant={selected ? "secondary" : "ghost"}
              size="icon"
              className={`-ml-2xs h-11 w-11 shrink-0 p-0 aria-disabled:opacity-50 [&_svg]:size-5 ${available ? "touch-none" : ""} ${isDragSource ? "focus-visible:ring-0" : ""}`}
              aria-label={t("menu.swap.handle", slot)}
              aria-pressed={selected}
              aria-disabled={!available}
              tabIndex={available ? undefined : -1}
              onFocus={() => {
                if (available) setHandleFocused(true);
                else recipeButton.current?.focus();
              }}
              onBlur={() => setHandleFocused(false)}
              onClick={(event) => {
                if (available) onSwap?.(event.currentTarget);
              }}
            >
              <GripVertical aria-hidden="true" />
            </Button>
          )}
          <MealRow
            meal={meal}
            onOpen={onOpen}
            action={swapTarget}
            buttonRef={recipeButton}
            className="min-h-[57px] flex-1 tablet:min-h-[67px]"
          />
        </div>
      </div>
      <div role="status" className={showFeedback ? "text-caption text-secondary" : "sr-only"}>
        {feedback && <p className="mx-sm my-xs">{feedback}</p>}
      </div>
    </div>
  );
}
