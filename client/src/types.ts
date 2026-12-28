// Request payloads, form state, and the response parts the API builds outside its
// serializers (save warnings and checklist events). Response types are generated
// from the Rails serializers into `src/api/types/`; import them from `@api/types`.
import type {
  BuyBy,
  MealTypeCode,
  PackageName,
  PackageSizeUnit,
  ShoppingCategoryCode,
  ShoppingListItem,
  UnitCode,
  WeekdayName,
} from "@api/types";

export type MealIngredientPayload = ({ ingredient_id: string } | { name: string }) & {
  quantity: string;
  unit: UnitCode;
  note: string | null;
};

export type MealPayload = {
  name: string;
  instructions: string | null;
  servings: number;
  recipe_url: string | null;
  meal_types: MealTypeCode[];
  preferred_days: WeekdayName[];
  ingredients: MealIngredientPayload[];
};

export type IngredientRowValues = {
  ingredient_id?: string;
  name: string;
  quantity: string;
  unit: UnitCode | "";
  note: string;
};

export type MealFormValues = {
  name: string;
  instructions: string;
  servings: string;
  recipe_url: string;
  meal_types: MealTypeCode[];
  preferred_days: WeekdayName[];
  ingredients: IngredientRowValues[];
};

/** A household's own ingredient, as its form holds it and the API adds or changes it. */
export type IngredientPayload = {
  name: string;
  shopping_category: ShoppingCategoryCode;
};

/** The answers to "How do you buy it?"; `omit` keeps it off shopping lists. */
export type BuyingChoice = BuyBy | "omit";

export type BuyingFormValues = {
  /** Empty until the household answers. */
  choice: BuyingChoice | "";
  package_name: PackageName | "";
  package_size: string;
  package_size_unit: PackageSizeUnit | "";
  brand: string;
  grams_per_cup: string;
  grams_per_piece: string;
};

export type HouseholdNamePayload = { name: string };
export type InviteMemberPayload = { name: string; email: string };

export type SettingsPayload = { default_people_count: number };

export type ReplacePayload = { expected_meal_id: string; meal_id: string };
export type SwapPayload = {
  a: { slot_id: string; expected_meal_id: string };
  b: { slot_id: string; expected_meal_id: string };
};

/** Rows are indexes into the saved meal's `ingredients`. */
export type RecipeWarning =
  | { code: "no_ingredients" }
  | { code: "duplicate_ingredient"; rows: number[] }
  | { code: "unlikely_amount"; row: number };

export type ShoppingListEvent =
  | { type: "list_changed"; menu_id: string; version: number }
  | { type: "item_changed"; menu_id: string; version: number; item: ShoppingListItem }
  | { type: "menu_changed"; menu_id: string };

export type CookbookCopyPayload = {
  codes: string[];
  locale: "en" | "es";
};
