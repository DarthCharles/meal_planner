import { describe, expect, it } from "vitest";

import type { MenuSummary } from "@api/types";

import { groupSavedWeeks, placeWeeks } from "./savedWeeks";

function week(week_start: string, week_end: string): MenuSummary {
  return { id: week_start, week_start, week_end, people_count: 2 };
}

describe("groupSavedWeeks", () => {
  it("uses the month and year of Monday even when Sunday falls in another month or year", () => {
    const november = week("2026-11-30", "2026-12-06");
    const december = week("2025-12-29", "2026-01-04");
    const january = week("2026-01-05", "2026-01-11");
    const { years, newestMonth } = groupSavedWeeks([december, january, november], "2026-12-09");

    expect(newestMonth).toBe("2026-11");
    expect(years).toEqual([
      {
        key: "2026",
        count: 2,
        months: [
          { key: "2026-11", weeks: [november] },
          { key: "2026-01", weeks: [january] },
        ],
      },
      { key: "2025", count: 1, months: [{ key: "2025-12", weeks: [december] }] },
    ]);
  });

  it("finds the newest month when only earlier years have past weeks", () => {
    const lastYear = week("2025-12-29", "2026-01-04");
    const earlier = week("2024-12-30", "2025-01-05");
    expect(groupSavedWeeks([earlier, lastYear], "2026-01-05").newestMonth).toBe("2025-12");
  });

  it("uses the local date and the supplied next week to keep every saved week in one place", () => {
    const past = week("2026-11-30", "2026-12-06");
    const current = week("2026-12-07", "2026-12-13");
    const nextWeek = week("2026-12-14", "2026-12-20");
    const later = week("2026-12-21", "2026-12-27");
    const latest = week("2026-12-28", "2027-01-03");
    const menus = [past, current, latest, nextWeek, later];
    const groups = groupSavedWeeks(menus, "2026-12-13", nextWeek);

    expect(groups.current).toBe(current);
    expect(groups.next).toBe(nextWeek);
    expect(groups.later).toEqual([latest, later]);
    expect(groups.years[0].months[0].weeks).toEqual([past]);
    expect(groupSavedWeeks(menus, "2026-12-13").later).toEqual([latest, later, nextWeek]);
  });
});

describe("placeWeeks", () => {
  // Wednesday, Friday, Saturday, and Sunday of one week.
  const wednesday = "2026-12-09";
  const friday = "2026-12-11";
  const saturday = "2026-12-12";
  const sunday = "2026-12-13";
  const nextCard = { which: "next", layout: "card" };
  const nextRow = { which: "next", layout: "row" };
  const currentCard = { which: "current", layout: "card" };
  const currentRow = { which: "current", layout: "row" };

  function place(today: string, state: Partial<Parameters<typeof placeWeeks>[0]> = {}) {
    return placeWeeks({
      today,
      currentPlanned: false,
      nextPlanned: false,
      ...state,
    });
  }

  it("lists only this week's row on a weekday once it is planned", () => {
    expect(place(wednesday, { currentPlanned: true })).toEqual([currentRow]);
    expect(place(friday, { currentPlanned: true })).toEqual([currentRow]);
  });

  it("offers next week on a weekend once this week is planned", () => {
    expect(place(saturday, { currentPlanned: true })).toEqual([nextCard, currentRow]);
    expect(place(sunday, { currentPlanned: true })).toEqual([nextCard, currentRow]);
  });

  it("leads with next week on any day once both weeks are planned", () => {
    for (const today of [wednesday, friday, saturday, sunday]) {
      expect(place(today, { currentPlanned: true, nextPlanned: true })).toEqual([
        nextCard,
        currentRow,
      ]);
    }
  });

  it("offers only this week on a weekday without a menu", () => {
    expect(place(wednesday)).toEqual([currentCard]);
    expect(place(friday)).toEqual([currentCard]);
  });

  it("leads with next week on a weekend and still offers this week", () => {
    expect(place(saturday)).toEqual([nextCard, currentRow]);
    expect(place(sunday)).toEqual([nextCard, currentRow]);
  });

  it("never hides a planned next week", () => {
    for (const today of [wednesday, friday, saturday, sunday]) {
      expect(place(today, { nextPlanned: true })).toEqual([currentCard, nextRow]);
    }
  });
});
