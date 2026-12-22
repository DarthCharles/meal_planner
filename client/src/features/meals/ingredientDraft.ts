import type { Ingredient } from "@api/types";

import type { Locale } from "../../i18n";
import { ingredientName } from "../../ingredientNames";
import { findIngredientByName } from "../../ingredientSearch";
import type { IngredientRowValues, MealPayload } from "../../types";

export function isEmptyIngredient({
  ingredient_id,
  name,
  quantity,
  unit,
  note,
}: IngredientRowValues) {
  return !ingredient_id && !name.trim() && !quantity.trim() && !unit && !note.trim();
}

/**
 * The rows the API receives, and for each one the index of the form row it came from:
 * the API names row errors and warnings by their index in the request.
 */
export function recipeRows(rows: IngredientRowValues[]) {
  const formIndexes: number[] = [];
  const ingredients: MealPayload["ingredients"] = [];
  rows.forEach((row, index) => {
    if (isEmptyIngredient(row) || !row.unit) return;
    formIndexes.push(index);
    ingredients.push({
      ...(row.ingredient_id ? { ingredient_id: row.ingredient_id } : { name: row.name.trim() }),
      quantity: row.quantity.trim(),
      unit: row.unit,
      note: row.note.trim() || null,
    });
  });
  return { ingredients, formIndexes };
}

const rowFieldPattern = /^ingredients\[(\d+)\](?:\.(\w+))?$/;
type RowField = "name" | "quantity" | "unit" | "note";
export type IngredientRowErrors = Partial<Record<RowField, string>>;

/** The form field an API error key such as `ingredients[2].unit` refers to. */
export function ingredientFieldForError(
  key: string,
  formIndexes: number[],
): { index: number; field: RowField } | undefined {
  const match = key.match(rowFieldPattern);
  if (!match) return;
  const index = formIndexes[Number(match[1])];
  if (index === undefined) return;
  const field = match[2];
  const formField: RowField =
    field === "quantity" || field === "unit" || field === "note" ? field : "name";
  return { index, field: formField };
}

/** The ingredient a row stands for: the picked one, or the one the API would match by name. */
export function rowIngredient(
  row: Pick<IngredientRowValues, "ingredient_id" | "name">,
  ingredients: Ingredient[] | undefined,
) {
  if (row.ingredient_id) return ingredients?.find((item) => item.id === row.ingredient_id);
  return ingredients && findIngredientByName(ingredients, row.name);
}

/** A picked ingredient's row reads in the current language; a typed one reads as typed. */
export function rowName(
  row: Pick<IngredientRowValues, "ingredient_id" | "name">,
  ingredients: Ingredient[] | undefined,
  locale: Locale,
) {
  const picked = row.ingredient_id ? rowIngredient(row, ingredients) : undefined;
  return picked ? ingredientName(picked, locale) : row.name;
}
