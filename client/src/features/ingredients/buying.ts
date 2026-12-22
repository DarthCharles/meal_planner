import type { Ingredient, IngredientBuying, PackageName, PackageSizeUnit } from "@api/types";

import { type Translate, unitLabel } from "../../i18n";
import type { BuyingChoice, BuyingFormValues } from "../../types";
import { formatAmount } from "../meals/quantity";

export const buyingChoices: readonly BuyingChoice[] = ["piece", "weight", "package", "omit"];
export const packageNames: readonly PackageName[] = [
  "jar",
  "can",
  "bag",
  "bottle",
  "box",
  "package",
];
export const packageSizeUnits: readonly PackageSizeUnit[] = ["g", "kg", "ml", "l", "piece"];
/** What the app counts for a cup or piece whose weight nobody knows, in grams. */
export const guessedWeights = { grams_per_cup: 240, grams_per_piece: 100 };

export function buyingFormValues(buying: IngredientBuying): BuyingFormValues {
  return {
    choice: buying.omit_from_shopping_list ? "omit" : (buying.buy_by ?? ""),
    package_name: buying.package_name ?? "",
    package_size: buying.package_size ?? "",
    package_size_unit: buying.package_size_unit ?? "",
    brand: buying.brand ?? "",
    grams_per_cup: buying.grams_per_cup ?? "",
    grams_per_piece: buying.grams_per_piece ?? "",
  };
}

/**
 * The whole answer to save. Leaving an ingredient off the list keeps how it was
 * bought, because recipes may measure it in its packages.
 */
export function buyingPayload(values: BuyingFormValues, saved: IngredientBuying): IngredientBuying {
  const text = (value: string) => value.trim() || null;
  const weights = {
    grams_per_cup: text(values.grams_per_cup),
    grams_per_piece: text(values.grams_per_piece),
  };
  if (values.choice === "omit" || values.choice === "") {
    return { ...saved, ...weights, omit_from_shopping_list: values.choice === "omit" };
  }
  const packaged = values.choice === "package";
  return {
    buy_by: values.choice,
    package_name: packaged ? values.package_name || null : null,
    package_size: packaged ? text(values.package_size) : null,
    package_size_unit: packaged ? values.package_size_unit || null : null,
    brand: text(values.brand),
    ...weights,
    omit_from_shopping_list: false,
  };
}

/** A positive decimal number up to 1000000, as the buying fields accept it. */
export function validBuyingNumber(value: string) {
  const text = value.trim();
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) && Number(text) > 0 && Number(text) <= 1_000_000;
}

/** Whether the household uses the ingredient, has answered how it buys it, or added it. */
export function inKitchen({ listed, meals, buying }: Ingredient) {
  return (
    !listed ||
    meals.length > 0 ||
    Object.values(buying).some((value) => value !== null && value !== false)
  );
}

/** The answer in a few words, or nothing when the household has not answered. */
export function buyingSummary(buying: IngredientBuying, t: Translate) {
  if (buying.omit_from_shopping_list) return t("ingredients.buying.omitted");
  if (!buying.buy_by) return;
  if (buying.buy_by !== "package") return t(`reference.buy_by.${buying.buy_by}`);
  return t("ingredients.buying.package_summary", {
    size: formatAmount(buying.package_size!, buying.package_size_unit!),
    package: unitLabel("package", 1, buying.package_name),
  });
}
