import type { Ingredient } from "@api/types";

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

/** The catalog ingredient a row refers to, by ID or by a name the API would match. */
export function rowIngredient(
  row: Pick<IngredientRowValues, "ingredient_id" | "name">,
  catalog: Ingredient[] | undefined,
) {
  if (row.ingredient_id) return catalog?.find((item) => item.id === row.ingredient_id);
  const name = normalizeName(row.name);
  return name ? catalog?.find((item) => normalizeName(item.name) === name) : undefined;
}

export function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}
