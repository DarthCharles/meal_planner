import type { MealTypeCode } from "@api/types";

import { mealTypeCodes } from "../../i18n/labels";

const [breakfast, lunch, dinner] = mealTypeCodes;
const slotGroups = [
  [breakfast, lunch],
  [breakfast, dinner],
  [lunch, dinner],
  [breakfast, lunch, dinner],
];

/** The planner fills each slot of a day with a different recipe. */
export function mealTimeShortfall(recipes: readonly { meal_types: MealTypeCode[] }[]) {
  const missing = mealTypeCodes.filter(
    (type) => !recipes.some(({ meal_types }) => meal_types.includes(type)),
  );
  if (missing.length) return missing;

  return slotGroups.find(
    (group) =>
      recipes.filter(({ meal_types }) => group.some((type) => meal_types.includes(type))).length <
      group.length,
  );
}
