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

export function canReceiveMeal(
  incoming: Meal,
  slot: { day: Day; meal: ScheduledMeal; type: string },
) {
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

export function swapPartners(menu: Menu) {
  const ids = menu.days.flatMap((day) => day.meals.map((meal) => meal.assignment_id).filter(isId));
  const partners = new Map<number, Set<number>>();
  for (const [index, source] of ids.entries()) {
    for (const destination of ids.slice(index + 1)) {
      if (!mealSwapAssignments(menu, source, destination)) continue;
      if (!partners.has(source)) partners.set(source, new Set());
      if (!partners.has(destination)) partners.set(destination, new Set());
      partners.get(source)?.add(destination);
      partners.get(destination)?.add(source);
    }
  }
  return partners;
}

export function swapSchedule(days: Day[]) {
  return JSON.stringify(
    days.map((day) => [
      day.id,
      day.weekday,
      day.meals.map((meal) => [
        meal.assignment_id,
        meal.id,
        meal.meal_type_id,
        meal.meal_type,
        meal.meal_types,
      ]),
    ]),
  );
}
