import { addDays, formatISO, intlFormat, parseISO } from "date-fns";

import type { MenuDay, Week } from "@api/types";

import { formatLocale, t } from "../../i18n";

/** The device's local calendar date as `YYYY-MM-DD`, the form the API takes and returns. */
export function localDateKey(now: Date) {
  return formatISO(now, { representation: "date" });
}

/** A `YYYY-MM-DD` calendar date as local midnight, for formatting. */
export function calendarDate(value: string) {
  return parseISO(value);
}

export function isCurrentWeek(week: Week, today: string) {
  return week.week_start <= today && today <= week.week_end;
}

export function partitionHomeDays(days: MenuDay[], today: string, selectedDate?: string) {
  return {
    selected:
      days.find((day) => day.date === selectedDate) ?? days.find((day) => day.date === today),
    past: days.filter((day) => day.date < today),
    later: days.filter((day) => day.date > today),
  };
}

function isNextWeek(week: Week, today: string) {
  const shift = (value: string) => localDateKey(addDays(calendarDate(value), -7));
  return shift(week.week_start) <= today && today <= shift(week.week_end);
}

export function menuPeriod(week: Week, today: string, label: "archive" | "header" = "archive") {
  if (week.week_start > today) {
    return label === "header" && isNextWeek(week, today)
      ? t("menu.next_week.title")
      : t("menu.saved.upcoming");
  }
  if (week.week_end < today) {
    return t(label === "header" ? "menu.saved.past_week" : "menu.saved.past");
  }
  return t(label === "header" ? "menu.screen.this_week" : "menu.saved.current");
}

export function formatMenuDateRange(week: Week, includeYear = true) {
  const format = (value: string) =>
    intlFormat(
      calendarDate(value),
      { month: "short", day: "numeric", year: includeYear ? "numeric" : undefined },
      { locale: formatLocale() },
    );
  return `${format(week.week_start)} — ${format(week.week_end)}`;
}

export function formatCompactMenuDateRange(week: Week, includeYear = true) {
  return new Intl.DateTimeFormat(formatLocale(), {
    month: "short",
    day: "numeric",
    year: includeYear ? "numeric" : undefined,
  }).formatRange(calendarDate(week.week_start), calendarDate(week.week_end));
}
