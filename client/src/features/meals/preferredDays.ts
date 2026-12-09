import type { WeekdayName } from "@api/types";

import { t } from "../../i18n";
import { dayLabel, weekdayNames } from "../../i18n/labels";

export { dayLabel };
export const weekdays = weekdayNames;
export const workweek: WeekdayName[] = weekdays.slice(0, 4);
export const weekend: WeekdayName[] = weekdays.slice(4);

export function preferredDaysLabel(days: WeekdayName[]) {
  if (!days.length || days.length === 7) return t("meals.preferred_days.any_day");
  if (sameDays(days, workweek)) return t("meals.preferred_days.workweek");
  if (sameDays(days, weekend)) return t("meals.preferred_days.weekend");
  return weekdays
    .filter((day) => days.includes(day))
    .map(dayLabel)
    .join(", ");
}

export function sameDays(left: WeekdayName[], right: WeekdayName[]) {
  return left.length === right.length && left.every((day) => right.includes(day));
}
