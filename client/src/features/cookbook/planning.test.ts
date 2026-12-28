import { describe, expect, it } from "vitest";

import type { MealTypeCode } from "@api/types";

import { mealTimeShortfall } from "./planning";

const recipes = (...groups: MealTypeCode[][]) => groups.map((meal_types) => ({ meal_types }));

describe("a day of cookbook recipes", () => {
  it("names an uncovered meal time", () => {
    expect(mealTimeShortfall(recipes(["breakfast"], ["dinner"]))).toEqual(["lunch"]);
  });

  it("names every uncovered meal time when only dinner is available", () => {
    expect(mealTimeShortfall(recipes(["dinner"]))).toEqual(["breakfast", "lunch"]);
  });

  it("requires different recipes when two meal times share one candidate", () => {
    expect(mealTimeShortfall(recipes(["breakfast", "dinner"], ["lunch"]))).toEqual([
      "breakfast",
      "dinner",
    ]);
  });

  it("requires three recipes even when each pair can be filled", () => {
    expect(
      mealTimeShortfall(
        recipes(["breakfast", "lunch", "dinner"], ["breakfast", "lunch", "dinner"]),
      ),
    ).toEqual(["breakfast", "lunch", "dinner"]);
  });

  it("allows distinct recipes across overlapping meal times", () => {
    expect(
      mealTimeShortfall(recipes(["breakfast", "lunch"], ["breakfast"], ["dinner"])),
    ).toBeUndefined();
  });
});
