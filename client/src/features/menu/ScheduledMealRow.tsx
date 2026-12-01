import { useLayoutEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { GripVertical } from "@darthcharles/greda/icons";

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
  feedback,
}: {
  meal: ScheduledMeal;
  weekday: string;
  onOpen: (meal: Meal) => void;
  onSwap?: (button: HTMLButtonElement) => void;
  available: boolean;
  selected: boolean;
  isDestination: boolean;
  feedback?: string;
}) {
  const { t } = useI18n();
  const recipeButton = useRef<HTMLButtonElement>(null);
  const swapButton = useRef<HTMLButtonElement>(null);
  const [handleFocused, setHandleFocused] = useState(false);

  useLayoutEffect(() => {
    if (!available && document.activeElement === swapButton.current) {
      recipeButton.current?.focus({ preventScroll: true });
    }
  }, [available]);

  return (
    <div className="min-w-0">
      <div
        className={`flex min-w-0 items-center rounded-xl ${selected ? "outline-2 outline-action" : isDestination ? "outline-1 outline-dashed outline-action" : ""}`}
      >
        {(onSwap || handleFocused) && (
          <Button
            ref={swapButton}
            type="button"
            variant={selected ? "secondary" : "ghost"}
            size="icon"
            className="-ml-2xs h-11 w-11 shrink-0 p-0 aria-disabled:opacity-50 [&_svg]:size-5"
            aria-label={t("menu.swap.handle", {
              name: meal.name,
              day: dayLabel(weekday),
              type: mealTypeLabel(typeof meal.meal_type === "string" ? meal.meal_type.trim() : ""),
            })}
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
          buttonRef={recipeButton}
          className="min-h-[57px] flex-1 tablet:min-h-[67px]"
        />
      </div>
      <div role="status" className="text-caption text-secondary">
        {feedback && <p className="mx-sm my-xs">{feedback}</p>}
      </div>
    </div>
  );
}
