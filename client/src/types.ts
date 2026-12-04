export type Weekday =
  "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

export type MealTypeName = "breakfast" | "lunch" | "dinner";

export type Meal = {
  id: number;
  name: string;
  description: string;
  servings: number;
  recipe_url?: string;
  meal_types: string[];
  preferred_days: Weekday[];
  ingredients: Ingredient[];
};

export type ScheduledMeal = Meal & {
  assignment_id?: number;
  meal_type_id?: number | null;
  meal_type?: string | null;
};

export type MealAssignmentEntry = {
  assignment_id: number;
  expected_meal_id: number;
  meal_id: number;
};

export type MealSwapAssignments = [MealAssignmentEntry, MealAssignmentEntry];
export type MealAssignmentChanges = [MealAssignmentEntry] | MealSwapAssignments;
export type ReplacementCandidate = Pick<Meal, "id" | "name">;

export type Ingredient = {
  id?: number;
  ingredient_id?: number;
  name: string;
  quantity: number | string;
  unit: string;
  preparation_note?: string | null;
  position?: number;
  package_quantity?: string | null;
  package_unit?: string | null;
};

export type Day = {
  id: number;
  weekday: string;
  meals: ScheduledMeal[];
};

export type MenuSummary = {
  id: number;
  from: string;
  to: string;
};

export type Menu = MenuSummary & {
  people_count: number;
  created_at?: string;
  generation_notices: string[];
  days: Day[];
};

export type MenuHome = {
  current_menu: Menu | null;
  next_week: Pick<MenuSummary, "from" | "to">;
  next_week_menu_id: number | null;
  next_meal_date: string | null;
  has_saved_menus: boolean;
  has_meals: boolean;
};

export type MealTypeOption = [string, number];

export type UnitOption = {
  code: string;
  name: string;
  dimension: "mass" | "volume" | "count" | "package";
  canonical_unit: string | null;
  factor: string | null;
};

export type IngredientOption = {
  id: number;
  name: string;
  shopping_category?: ShoppingCategoryCode;
};
export type IngredientCatalogEntry = IngredientOption & {
  shopping_category: ShoppingCategoryCode;
  meals: { id: number; name: string }[];
};
export type ShoppingCategoryCode =
  | "produce"
  | "meat"
  | "deli"
  | "dairy_eggs"
  | "bakery_tortillas"
  | "pantry"
  | "frozen"
  | "uncategorized";

export type ShoppingCategory = { code: ShoppingCategoryCode; position: number };
export type IngredientPayload = { name: string; shopping_category?: ShoppingCategoryCode };

export type ShoppingPurchase = {
  ingredient_id: number;
  name: string;
  shopping_category: ShoppingCategoryCode;
  quantity: string | null;
  unit: string | null;
  presentation?: IngredientShoppingProfile;
};

export type ShoppingListItem = ShoppingPurchase & {
  status: "calculated" | "approximate" | "unquantified";
  required_quantity: string | null;
  required_unit: string | null;
  approximate?: boolean;
};

type ShoppingListDetails = {
  menu_id: number;
  from: string;
  to: string;
  people_count: number;
  categories: ShoppingCategory[];
  meals_without_ingredients: { id: number; name: string }[];
};

export type ShoppingList = ShoppingListDetails & {
  items: ShoppingListItem[];
  conversion_warnings: {
    ingredient_id: number;
    name: string;
    units: string[];
    target_unit: string | null;
    reason: "measurement_reference_missing";
  }[];
};

export type SharedShoppingListItem = ShoppingPurchase & {
  id: number;
  checked_at: string | null;
};

export type SharedShoppingList = ShoppingListDetails & {
  id: number;
  items: SharedShoppingListItem[];
};

export type ShoppingCheckPayload = { checked: boolean };

export type IngredientShoppingProfile = {
  ingredient_id: number;
  mode: "bulk" | "piece" | "package";
  shopping_unit: string;
  package_quantity: string | null;
  package_unit: string | null;
  piece_weight?: { quantity: string; reference_quantity: string } | null;
};

export type IngredientShoppingProfilePayload = Omit<IngredientShoppingProfile, "ingredient_id">;

export type MeasurementReference = {
  kind: "density" | "piece_weight";
  quantity: string;
  reference_quantity: string;
  source: string;
  description: string;
  approximate: boolean;
};

export type MealForm = {
  servings: string;
  name: string;
  description: string;
  recipe_url: string;
  meal_type_ids: number[];
  preferred_days: Weekday[];
  ingredients: IngredientForm[];
};

export type IngredientForm = {
  ingredient_id?: number;
  name: string;
  quantity: string;
  unit: string;
  preparation_note: string;
  package_quantity?: string;
  package_unit?: string;
};

export type MealPayload = Omit<MealForm, "ingredients"> & {
  ingredients: (Omit<
    IngredientForm,
    "ingredient_id" | "name" | "package_quantity" | "package_unit"
  > &
    ({ ingredient_id: number; name?: never } | { name: string; ingredient_id?: never }) & {
      ingredient_package?: { quantity: string; unit: string };
    })[];
};
