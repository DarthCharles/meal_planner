import type { Ref } from "react";

import { Button } from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import { useI18n } from "../../i18n";
import type { Meal, ScheduledMeal } from "../../types";
import { mealTypeColorClassName, mealTypeLabel } from "./mealTypes";

export function MealRow({
  meal,
  onOpen,
  action,
  buttonRef,
  className = "",
  variant = "default",
}: {
  meal: ScheduledMeal;
  onOpen: (meal: Meal) => void;
  action?: { label: string; onSelect: (button: HTMLButtonElement) => void };
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  variant?: "default" | "hero";
}) {
  const { t } = useI18n();
  const hero = variant === "hero";
  const mealType = typeof meal.meal_type === "string" ? meal.meal_type.trim() : "";
  const label = mealType ? mealTypeLabel(mealType) : t("meals.row.generic_type");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="ghost"
      aria-label={action?.label ?? t("meals.row.view_meal", { type: label, name: meal.name })}
      className={`flex h-auto min-h-[44px] w-full min-w-0 items-center justify-start gap-sm rounded-xl text-left whitespace-normal hover:bg-accent ${hero ? "bg-transparent px-xs py-sm wide:min-h-[88px]" : "bg-card px-sm py-xs"} ${className}`}
      onClick={(event) => {
        if (action) action.onSelect(event.currentTarget);
        else onOpen(meal);
      }}
    >
      <span
        className={`min-w-0 flex-1 ${hero ? "flex items-center gap-xs tablet:grid" : "grid gap-2xs"}`}
      >
        <span
          className={`text-caption wrap-anywhere ${hero ? `${mealTypeColorClassName(mealType)} w-fit max-w-[50%] shrink-0 rounded-[5px] px-2xs py-2xs tablet:max-w-full` : "text-muted-foreground"}`}
        >
          {label}
        </span>
        <span className="min-w-0 text-body break-words text-pretty text-foreground">
          {meal.name}
        </span>
      </span>
      {!action && (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      )}
    </Button>
  );
}
