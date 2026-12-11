import type { ComponentProps } from "react";

import { Card } from "@darthcharles/greda";
import { intlFormat } from "date-fns";

import type { Meal, MenuDay, MenuSlot } from "@api/types";

import { formatLocale, useI18n } from "../../i18n";
import { dayLabel } from "../meals/preferredDays";
import { calendarDate } from "./menuDates";
import { ScheduledMealRow } from "./ScheduledMealRow";

export function DayCard({
  day,
  featured,
  onOpenMeal,
  getEditControl,
}: {
  day: MenuDay;
  featured: boolean;
  onOpenMeal: (meal: Meal) => void;
  getEditControl: (slot: MenuSlot) => ComponentProps<typeof ScheduledMealRow>["edit"];
}) {
  const { t } = useI18n();
  return (
    <Card
      role="article"
      className={`rounded-[20px] border bg-card px-sm py-xs shadow-sm tablet:px-md tablet:py-sm ${featured ? "border-action" : "border-secondary"}`}
    >
      <div className="mb-md flex flex-wrap items-baseline justify-between gap-x-sm gap-y-2xs">
        <h4 className="m-0 font-heading text-[23px] font-semibold">{dayLabel(day.weekday)}</h4>
        <div className="flex flex-wrap items-baseline gap-x-xs text-caption text-muted-foreground">
          {featured && <span className="font-medium">{t("menu.day_card.today")}</span>}
          <time dateTime={day.date}>
            {intlFormat(
              calendarDate(day.date),
              { month: "short", day: "numeric" },
              { locale: formatLocale() },
            )}
          </time>
        </div>
      </div>
      <div className="grid gap-3xs">
        {day.slots.map((slot) => (
          <ScheduledMealRow
            key={slot.id}
            slot={slot}
            onOpen={onOpenMeal}
            edit={getEditControl(slot)}
          />
        ))}
      </div>
    </Card>
  );
}
