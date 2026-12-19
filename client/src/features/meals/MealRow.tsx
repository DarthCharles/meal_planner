import { Button } from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import type { Meal } from "@api/types";

import { useI18n } from "../../i18n";
import { mealTypeLabel } from "./mealTypes";

export function MealRow({
  meal,
  mealType = "",
  onOpen,
  showChevron = true,
  className = "",
}: {
  meal: Meal;
  mealType?: string;
  onOpen: (meal: Meal) => void;
  showChevron?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const label = mealType ? mealTypeLabel(mealType) : t("meals.row.generic_type");
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={t("meals.row.view_meal", { type: label, name: meal.name })}
      className={`h-auto w-full min-w-0 justify-start text-left whitespace-normal ${className}`}
      onClick={() => onOpen(meal)}
    >
      <span className="grid min-w-0 flex-1 gap-2xs">
        <span className="text-caption wrap-anywhere text-muted-foreground">{label}</span>
        <span className="min-w-0 text-body break-words text-pretty text-foreground">
          {meal.name}
        </span>
      </span>
      {showChevron && (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      )}
    </Button>
  );
}
