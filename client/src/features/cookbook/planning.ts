import type { MealTypeCode } from "@api/types";

import { mealTypeCodes } from "../../i18n/labels";

const weeklyRecipeTarget = 7;

export function weeklyRecipeShortfalls(recipes: readonly { meal_types: MealTypeCode[] }[]) {
  return mealTypeCodes.flatMap((mealTime) => {
    const count =
      weeklyRecipeTarget - recipes.filter(({ meal_types }) => meal_types.includes(mealTime)).length;
    return count > 0 ? [{ mealTime, count }] : [];
  });
}

const [breakfast, lunch, dinner] = mealTypeCodes;
const slotGroups = [
  [breakfast],
  [lunch],
  [dinner],
  [breakfast, lunch],
  [breakfast, dinner],
  [lunch, dinner],
  [breakfast, lunch, dinner],
];

/** The planner fills each slot of a day with a different recipe. */
export function hasRecipesForEveryMealTime(recipes: readonly { meal_types: MealTypeCode[] }[]) {
  return slotGroups.every(
    (group) =>
      recipes.filter(({ meal_types }) => group.some((type) => meal_types.includes(type))).length >=
      group.length,
  );
}
