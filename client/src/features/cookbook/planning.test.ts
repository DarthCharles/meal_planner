import { describe, expect, it } from "vitest";

import type { MealTypeCode } from "@api/types";

import { hasRecipesForEveryMealTime, weeklyRecipeShortfalls } from "./planning";

const recipes = (...groups: MealTypeCode[][]) => groups.map((meal_types) => ({ meal_types }));

describe("a day of cookbook recipes", () => {
  it("requires every meal time even when there are enough dishes", () => {
    expect(hasRecipesForEveryMealTime(recipes(["breakfast"], ["breakfast"], ["dinner"]))).toBe(
      false,
    );
  });

  it("requires different recipes when two meal times share one candidate", () => {
    expect(hasRecipesForEveryMealTime(recipes(["breakfast", "dinner"], ["lunch"], ["lunch"]))).toBe(
      false,
    );
  });

  it("requires three recipes even when each pair can be filled", () => {
    expect(
      hasRecipesForEveryMealTime(
        recipes(["breakfast", "lunch", "dinner"], ["breakfast", "lunch", "dinner"]),
      ),
    ).toBe(false);
  });

  it("allows distinct recipes across overlapping meal times", () => {
    expect(
      hasRecipesForEveryMealTime(recipes(["breakfast", "lunch"], ["breakfast"], ["dinner"])),
    ).toBe(true);
  });
});

describe("a week of cookbook recipes without repeats", () => {
  it("counts a recipe in each of its meal times and lists shortfalls in meal order", () => {
    const available = recipes(
      ...Array<MealTypeCode[]>(3).fill(["breakfast", "lunch", "dinner"]),
      ["breakfast", "lunch"],
      ...Array<MealTypeCode[]>(3).fill(["lunch"]),
    );
    expect(weeklyRecipeShortfalls(available)).toEqual([
      { mealTime: "breakfast", count: 3 },
      { mealTime: "dinner", count: 4 },
    ]);
  });

  it("has no shortfall at seven or more recipes per meal time", () => {
    const available = recipes(...Array<MealTypeCode[]>(7).fill(["breakfast", "lunch", "dinner"]), [
      "dinner",
    ]);
    expect(weeklyRecipeShortfalls(available)).toEqual([]);
  });

  it("needs seven recipes for each meal time in an empty library", () => {
    expect(weeklyRecipeShortfalls([])).toEqual([
      { mealTime: "breakfast", count: 7 },
      { mealTime: "lunch", count: 7 },
      { mealTime: "dinner", count: 7 },
    ]);
  });
});
