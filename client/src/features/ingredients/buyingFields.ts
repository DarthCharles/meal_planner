import type { BuyBy, Ingredient, PackageName, PackageSizeUnit } from "@api/types";

import type { IngredientFormValues, IngredientPayload } from "../../types";

export const buyByCodes: readonly BuyBy[] = ["piece", "weight", "volume", "package"];
export const packageNames: readonly PackageName[] = [
  "jar",
  "can",
  "bag",
  "bottle",
  "box",
  "package",
];
export const packageSizeUnits: readonly PackageSizeUnit[] = ["g", "ml", "piece"];
export const ingredientFields = [
  "name",
  "shopping_category",
  "buy_by",
  "package_name",
  "package_size",
  "package_size_unit",
  "grams_per_piece",
  "grams_per_ml",
  "omit_from_shopping_list",
] as const;

export function ingredientFormValues(ingredient?: Ingredient): IngredientFormValues {
  return {
    name: ingredient?.name ?? "",
    shopping_category: ingredient?.shopping_category ?? "uncategorized",
    buy_by: ingredient?.buy_by ?? "weight",
    package_name: ingredient?.package_name ?? "",
    package_size: ingredient?.package_size ?? "",
    package_size_unit: ingredient?.package_size_unit ?? "",
    grams_per_piece: ingredient?.grams_per_piece ?? "",
    grams_per_ml: ingredient?.grams_per_ml ?? "",
    omit_from_shopping_list: ingredient?.omit_from_shopping_list ?? false,
  };
}

/** The whole ingredient as the API takes it; blank optional fields clear the saved value. */
export function ingredientPayload(values: IngredientFormValues): IngredientPayload {
  const text = (value: string) => value.trim() || null;
  return {
    name: values.name.trim(),
    shopping_category: values.shopping_category,
    buy_by: values.buy_by,
    package_name: values.package_name || null,
    package_size: text(values.package_size),
    package_size_unit: values.package_size_unit || null,
    grams_per_piece: text(values.grams_per_piece),
    grams_per_ml: text(values.grams_per_ml),
    omit_from_shopping_list: values.omit_from_shopping_list,
  };
}

/** A positive decimal number up to 1000000, as the buying fields accept it. */
export function validBuyingNumber(value: string) {
  const text = value.trim();
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) && Number(text) > 0 && Number(text) <= 1_000_000;
}
