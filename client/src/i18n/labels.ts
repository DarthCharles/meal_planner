import type { MealTypeCode, WeekdayName } from "@api/types";

import { t } from ".";

export const mealTypeCodes: readonly MealTypeCode[] = ["breakfast", "lunch", "dinner"];
export const weekdayNames: readonly WeekdayName[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

export function mealTypeLabel(code: string): string {
  return mealTypeCodes.includes(code as MealTypeCode)
    ? t(`reference.meal_types.${code as MealTypeCode}`)
    : code;
}

export function dayLabel(day: string): string {
  return weekdayNames.includes(day as WeekdayName)
    ? t(`reference.weekdays.${day as WeekdayName}`)
    : day;
}
