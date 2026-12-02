import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { GripVertical, Replace } from "@darthcharles/greda/icons";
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
  replace,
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
  replace?: { label: string; disabled: boolean; open: (button: HTMLButtonElement) => void };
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
    disabled: !available || isDestination,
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
              variant={selected || isDestination ? "secondary" : "ghost"}
              size={isDestination ? "sm" : "icon"}
              className={`-ml-2xs min-h-11 shrink-0 aria-disabled:opacity-50 ${isDestination ? "h-auto max-w-24 px-xs text-center text-label whitespace-normal" : "w-11 p-0 [&_svg]:size-5"} ${available && !isDestination ? "touch-none" : ""} ${isDragSource ? "focus-visible:ring-0" : ""}`}
              aria-label={t(isDestination ? "menu.swap.target" : "menu.swap.handle", slot)}
              aria-pressed={isDestination ? undefined : selected}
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
              {isDestination ? t("menu.swap.here") : <GripVertical aria-hidden="true" />}
            </Button>
          )}
          <MealRow
            meal={meal}
            onOpen={onOpen}
            showChevron={!replace}
            buttonRef={recipeButton}
            className="min-h-[57px] flex-1 tablet:min-h-[67px]"
          />
          {replace && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 p-0 aria-disabled:opacity-50 [&_svg]:size-5"
              aria-label={replace.label}
              title={replace.label}
              aria-haspopup="dialog"
              aria-disabled={replace.disabled}
              tabIndex={replace.disabled ? -1 : undefined}
              onClick={(event) => {
                if (!replace.disabled) replace.open(event.currentTarget);
              }}
            >
              <Replace aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
      <div role="status" className={showFeedback ? "text-caption text-secondary" : "sr-only"}>
        {feedback && <p className="mx-sm my-xs">{feedback}</p>}
      </div>
    </div>
  );
}
