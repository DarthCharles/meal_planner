import { afterEach, describe, expect, it } from "vitest";

import type { MenuDay } from "@api/types";

import { setLocale } from "../../i18n";
import {
  calendarDate,
  formatMenuDateRange,
  formatMenuMonth,
  isCurrentWeek,
  localDateKey,
  partitionHomeDays,
} from "./menuDates";

const week = { week_start: "2026-12-07", week_end: "2026-12-13" };
afterEach(() => setLocale("en"));

describe("menu dates", () => {
  it("uses the device's local calendar date", () => {
    expect(localDateKey(new Date(2026, 11, 9, 23, 30))).toBe("2026-12-09");
    expect(localDateKey(calendarDate("2026-12-31"))).toBe("2026-12-31");
  });

  it("finds the current week inclusively", () => {
    expect(isCurrentWeek(week, "2026-12-07")).toBe(true);
    expect(isCurrentWeek(week, "2026-12-13")).toBe(true);
    expect(isCurrentWeek(week, "2026-12-14")).toBe(false);
  });

  it("capitalizes month headings in the interface language", () => {
    expect(formatMenuMonth("2026-12-07")).toBe("December 2026");
    setLocale("es");
    expect(formatMenuMonth("2026-12-07")).toBe("Diciembre de 2026");
  });

  it("formats the range in the selected language", () => {
    expect(formatMenuDateRange(week)).toBe("Dec 7, 2026 — Dec 13, 2026");
    setLocale("es");
    expect(formatMenuDateRange(week)).toMatch(/^7 dic\.? 2026 — 13 dic\.? 2026$/);
  });
});

describe("Home's week", () => {
  const weekdays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ] as const;
  const days: MenuDay[] = weekdays.map((weekday, index) => ({
    weekday,
    date: `2026-12-${String(index + 7).padStart(2, "0")}`,
    slots: [],
  }));

  it("starts on Monday with no past days", () => {
    expect(partitionHomeDays(days, "2026-12-07")).toEqual({
      selected: days[0],
      past: [],
      later: days.slice(1),
    });
  });

  it("keeps the groups anchored to today after another date is selected", () => {
    expect(partitionHomeDays(days, "2026-12-09", "2026-12-12")).toEqual({
      selected: days[5],
      past: days.slice(0, 2),
      later: days.slice(3),
    });
  });

  it("ends on Sunday with no later days", () => {
    expect(partitionHomeDays(days, "2026-12-13")).toEqual({
      selected: days[6],
      past: days.slice(0, 6),
      later: [],
    });
  });

  it("falls back to today when the requested day is outside the week", () => {
    expect(partitionHomeDays(days, "2026-12-09", "2026-12-14").selected).toEqual(days[2]);
  });
});
