import type { Meal, MealTypeCatalog, UnitCatalog } from "@api/types";

// Shown, labeled as examples, when My Meals or the recipe form cannot load the API's data.
function demoMeal(id: string, name: string, instructions: string, types: Meal["meal_types"]): Meal {
  return {
    id,
    name,
    instructions,
    servings: 1,
    recipe_url: null,
    meal_types: types,
    preferred_days: [],
    archived_at: null,
    ingredients: [],
  };
}

export const demoMeals: Meal[] = [
  demoMeal("demo-1", "Huevos a la mexicana", "Eggs with tomato, onion, and chile.", ["breakfast"]),
  demoMeal("demo-2", "Calabacitas con queso", "Tender squash with corn and queso fresco.", [
    "lunch",
    "dinner",
  ]),
  demoMeal("demo-3", "Avena cocida", "Warm oats with cinnamon and seasonal fruit.", [
    "breakfast",
    "dinner",
  ]),
];

export const demoMealTypes: MealTypeCatalog[] = [
  { code: "breakfast", position: 0 },
  { code: "lunch", position: 1 },
  { code: "dinner", position: 2 },
];

export const demoUnits: UnitCatalog[] = [
  { code: "g", position: 0, dimension: "mass", base_unit: "g", factor: 1 },
  { code: "kg", position: 1, dimension: "mass", base_unit: "g", factor: 1000 },
  { code: "ml", position: 2, dimension: "volume", base_unit: "ml", factor: 1 },
  { code: "l", position: 3, dimension: "volume", base_unit: "ml", factor: 1000 },
  { code: "teaspoon", position: 4, dimension: "volume", base_unit: "ml", factor: 5 },
  { code: "tablespoon", position: 5, dimension: "volume", base_unit: "ml", factor: 15 },
  { code: "cup", position: 6, dimension: "volume", base_unit: "ml", factor: 240 },
  { code: "piece", position: 7, dimension: "count", base_unit: "piece", factor: 1 },
  { code: "package", position: 8, dimension: "package", base_unit: "package", factor: null },
];
