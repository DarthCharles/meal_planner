import type { MenuSummary, Week } from "@api/types";

import { isCurrentWeek, isWeekendDate } from "./menuDates";

type SavedMonth = { key: string; weeks: MenuSummary[] };
export type SavedYear = { key: string; months: SavedMonth[]; count: number };

export function groupSavedWeeks(menus: readonly MenuSummary[], today: string, nextWeek?: Week) {
  const years = new Map<string, SavedYear>();
  const later: MenuSummary[] = [];
  let current: MenuSummary | undefined;
  let next: MenuSummary | undefined;
  let newestMonth: string | undefined;

  for (const menu of [...menus].sort((a, b) => b.week_start.localeCompare(a.week_start))) {
    const start = menu.week_start;
    if (isCurrentWeek(menu, today)) {
      current = menu;
    } else if (start === nextWeek?.week_start) {
      next = menu;
    } else if (start > today) {
      later.push(menu);
    } else {
      const yearKey = start.slice(0, 4);
      const monthKey = start.slice(0, 7);
      newestMonth ??= monthKey;

      let year = years.get(yearKey);
      if (!year) {
        year = { key: yearKey, months: [], count: 0 };
        years.set(yearKey, year);
      }
      let month = year.months[year.months.length - 1];
      if (month?.key !== monthKey) {
        month = { key: monthKey, weeks: [] };
        year.months.push(month);
      }
      month.weeks.push(menu);
      year.count += 1;
    }
  }

  return { current, next, later, years: [...years.values()], newestMonth };
}

export type WeekPlacement = { which: "current" | "next"; layout: "card" | "row" };

/**
 * Which of this week and next week Saved Menus shows, top to bottom. Next week is
 * listed once it has a menu, and offered from Saturday. It leads as the card unless
 * it already has a menu and this week still needs one. A saved menu is never hidden.
 */
export function placeWeeks({
  today,
  currentPlanned,
  nextPlanned,
}: {
  today: string;
  currentPlanned: boolean;
  nextPlanned: boolean;
}): WeekPlacement[] {
  if (!nextPlanned && !isWeekendDate(today)) {
    return [{ which: "current", layout: currentPlanned ? "row" : "card" }];
  }
  if (nextPlanned && !currentPlanned) {
    return [
      { which: "current", layout: "card" },
      { which: "next", layout: "row" },
    ];
  }
  return [
    { which: "next", layout: "card" },
    { which: "current", layout: "row" },
  ];
}
