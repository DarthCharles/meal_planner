import type { Day, Meal, MealSwapAssignments, Menu, ScheduledMeal } from "../../types";

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function findScheduledSlot(menu: Menu, assignmentId: number | undefined) {
  if (!isId(assignmentId)) return;
  const matches = menu.days.flatMap((day) =>
    day.meals.filter((meal) => meal.assignment_id === assignmentId).map((meal) => ({ day, meal })),
  );
  if (matches.length !== 1) return;
  const [{ day, meal }] = matches;
  if (!isId(day.id) || !isId(meal.id) || !isId(meal.meal_type_id)) return;
  if (typeof meal.meal_type !== "string" || !meal.meal_type.trim()) return;
  return { day, meal, type: meal.meal_type };
}

function canReceiveMeal(incoming: Meal, slot: { day: Day; meal: ScheduledMeal; type: string }) {
  return (
    Array.isArray(incoming.meal_types) &&
    incoming.meal_types.includes(slot.type) &&
    !slot.day.meals.some((meal) => meal !== slot.meal && meal.id === incoming.id)
  );
}

export function mealSwapAssignments(
  menu: Menu,
  sourceId: number,
  destinationId: number,
): MealSwapAssignments | undefined {
  const source = findScheduledSlot(menu, sourceId);
  const destination = findScheduledSlot(menu, destinationId);
  if (
    sourceId === destinationId ||
    !source ||
    !destination ||
    source.day.id === destination.day.id ||
    source.day.weekday.toLowerCase() === destination.day.weekday.toLowerCase() ||
    source.meal.id === destination.meal.id ||
    !canReceiveMeal(source.meal, destination) ||
    !canReceiveMeal(destination.meal, source)
  )
    return;

  return [
    { assignment_id: sourceId, expected_meal_id: source.meal.id, meal_id: destination.meal.id },
    {
      assignment_id: destinationId,
      expected_meal_id: destination.meal.id,
      meal_id: source.meal.id,
    },
  ];
}
