import { addDays, formatISO, intlFormat, isWeekend, parseISO, startOfWeek } from "date-fns";

import type { Week } from "@api/types";

import { formatLocale } from "../../i18n";

/** The device's local calendar date as `YYYY-MM-DD`, the form the API takes and returns. */
export function localDateKey(now: Date) {
  return formatISO(now, { representation: "date" });
}

/** A `YYYY-MM-DD` calendar date as local midnight, for formatting. */
export function calendarDate(value: string) {
  return parseISO(value);
}

export function isWeekendDate(date: string) {
  return isWeekend(calendarDate(date));
}

/** Calendar dates used for layout while the server's week data is pending. */
export function calendarWeekDates(date: string, offset = 0) {
  const monday = startOfWeek(calendarDate(date), { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, index) => localDateKey(addDays(monday, offset + index)));
}

export function isCurrentWeek(week: Week, today: string) {
  return week.week_start <= today && today <= week.week_end;
}

export function partitionHomeDays<Day extends { date: string }>(
  days: Day[],
  today: string,
  selectedDate?: string,
) {
  return {
    selected:
      days.find((day) => day.date === selectedDate) ?? days.find((day) => day.date === today),
    past: days.filter((day) => day.date < today),
    later: days.filter((day) => day.date > today),
  };
}

export function formatMenuMonth(date: string, includeYear = true) {
  const locale = formatLocale();
  const label = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: includeYear ? "numeric" : undefined,
  }).format(calendarDate(date));
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

export function formatMenuDateRange(week: Week) {
  const format = (value: string) =>
    intlFormat(
      calendarDate(value),
      { month: "short", day: "numeric", year: "numeric" },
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
