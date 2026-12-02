import type { ComponentProps } from "react";

import { Card } from "@darthcharles/greda";
import { utc } from "@date-fns/utc";
import { formatISO, intlFormat } from "date-fns";

import { formatLocale, useI18n } from "../../i18n";
import type { Day, Meal, ScheduledMeal } from "../../types";
import { dayLabel } from "../meals/preferredDays";
import { ScheduledMealRow } from "./ScheduledMealRow";

export function DayCard({
  day,
  date,
  featured,
  onOpenMeal,
  getSwapControl,
  getReplaceControl,
}: {
  day: Day;
  date: Date;
  featured: boolean;
  onOpenMeal: (meal: Meal) => void;
  getReplaceControl: (meal: ScheduledMeal) => ComponentProps<typeof ScheduledMealRow>["replace"];
  getSwapControl: (
    meal: ScheduledMeal,
  ) => Pick<
    ComponentProps<typeof ScheduledMealRow>,
    | "onSwap"
    | "available"
    | "selected"
    | "isDestination"
    | "dragDestination"
    | "feedback"
    | "showFeedback"
  >;
}) {
  const { t } = useI18n();
  return (
    <Card
      role="article"
      className={`rounded-[20px] border bg-card px-sm py-xs shadow-sm tablet:px-md tablet:py-sm ${featured ? "border-action" : "border-border"}`}
    >
      <div className="mb-md flex flex-wrap items-baseline justify-between gap-x-sm gap-y-2xs">
        <h4 className="m-0 font-display text-[23px] font-semibold">{dayLabel(day.weekday)}</h4>
        <div className="flex flex-wrap items-baseline gap-x-xs text-caption text-muted-foreground">
          {featured && <span className="font-medium">{t("menu.day_card.today")}</span>}
          <time dateTime={formatISO(date, { representation: "date", in: utc })}>
            {intlFormat(
              date,
              { month: "short", day: "numeric", timeZone: "UTC" },
              { locale: formatLocale() },
            )}
          </time>
        </div>
      </div>
      <div className="grid gap-3xs">
        {day.meals.map((meal, index) => (
          <ScheduledMealRow
            key={meal.assignment_id ?? `${meal.id}-${index}`}
            meal={meal}
            onOpen={onOpenMeal}
            weekday={day.weekday}
            replace={getReplaceControl(meal)}
            {...getSwapControl(meal)}
          />
        ))}
      </div>
    </Card>
  );
}
