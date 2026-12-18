import type { FieldError } from "../api";
import { AccessTokenError, ApiError, NetworkError } from "../api";
import type { MergeWarning, RecipeWarning } from "../types";
import { formatList, t, type TranslationKey } from ".";
import { mealTypeLabel } from "./labels";

export const errorCodes = [
  "unauthenticated",
  "account_required",
  "authentication_unavailable",
  "owner_required",
  "member_not_found",
  "email_taken",
  "cannot_remove_self",
  "member_joined",
  "account_service_unavailable",
  "validation_failed",
  "database_busy",
  "meal_not_found",
  "ingredient_not_found",
  "ingredient_in_use",
  "same_ingredient",
  "package_size_required",
  "menu_not_found",
  "menu_exists",
  "menu_in_past",
  "insufficient_meals",
  "slot_not_found",
  "stale_slot",
  "meal_already_scheduled",
  "invalid_swap",
  "incompatible_meal_type",
  "duplicate_daily_meal",
  "shopping_list_not_found",
  "shopping_list_item_not_found",
] as const;

export const fieldErrorCodes = [
  "blank",
  "taken",
  "too_long",
  "inclusion",
  "invalid",
  "not_a_number",
  "not_an_integer",
  "in",
  "greater_than",
  "less_than_or_equal_to",
  "not_found",
  "archived",
  "ingredient_id_or_name",
  "package_size_unknown",
  "not_monday",
  "too_early",
] as const;

const swapReasons = ["same_slot", "same_day", "same_meal"] as const;

function known<T extends string>(codes: readonly T[], code: unknown): code is T {
  return typeof code === "string" && (codes as readonly string[]).includes(code);
}

/** Use a screen's fallback for network failures and errors without a known code. */
export function errorMessage(error: unknown, fallback?: TranslationKey): string {
  if (error instanceof AccessTokenError) return t("errors.authentication_unavailable");
  if (error instanceof NetworkError) return t(fallback ?? "errors.network");
  if (!(error instanceof ApiError) || !known(errorCodes, error.code)) {
    return t(fallback ?? "errors.unknown");
  }
  const { code, details } = error;
  if (code === "insufficient_meals") {
    const types = Array.isArray(details.meal_types) ? details.meal_types.map(String) : [];
    return t("errors.insufficient_meals", {
      types: formatList(types.map(mealTypeLabel)),
      count: types.length,
      available: Number(details.available ?? 0),
    });
  }
  if (code === "invalid_swap" && known(swapReasons, details.reason)) {
    return t(`errors.invalid_swap_reasons.${details.reason}`);
  }
  return t(`errors.${code}` as TranslationKey);
}

/** The message for one entry of `error.fields`. */
export function fieldErrorMessage({ code, count }: FieldError): string {
  if (!known(fieldErrorCodes, code)) return t("field_errors.invalid");
  if (code === "in" && typeof count === "object" && count !== null) {
    const { min, max } = count as { min?: number; max?: number };
    return t("field_errors.in", { min: Number(min), max: Number(max) });
  }
  return t(`field_errors.${code}` as TranslationKey, {
    count: typeof count === "number" ? count : 0,
  });
}

/** The first message for each rejected field, keyed as the API names the field. */
export function fieldErrorMessages(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== "validation_failed") return {};
  return Object.fromEntries(
    Object.entries(error.fields).flatMap(([field, errors]) =>
      errors[0] ? [[field, fieldErrorMessage(errors[0])]] : [],
    ),
  );
}

export const recipeWarningCodes = [
  "no_ingredients",
  "duplicate_ingredient",
  "unlikely_amount",
  "similar_ingredient_created",
  "cannot_convert",
] as const;

/**
 * The message for a recipe save warning. `rowName` names a row of the saved meal;
 * `ingredientName` names a catalog ingredient by ID.
 */
export function recipeWarningMessage(
  warning: RecipeWarning,
  rowName: (row: number) => string,
  ingredientName: (id: string) => string | undefined,
): string {
  switch (warning.code) {
    case "no_ingredients":
      return t("warnings.no_ingredients");
    case "duplicate_ingredient":
      return t("warnings.duplicate_ingredient", { name: rowName(warning.rows[0] ?? 0) });
    case "unlikely_amount":
      return t("warnings.unlikely_amount", { name: rowName(warning.row) });
    case "similar_ingredient_created": {
      const similar = warning.ingredient_ids.flatMap((id) => ingredientName(id) ?? []);
      return similar.length
        ? t("warnings.similar_ingredient_created", {
            name: rowName(warning.row),
            similar: formatList(similar),
          })
        : t("warnings.similar_ingredient_unknown", { name: rowName(warning.row) });
    }
    case "cannot_convert":
      return t("warnings.cannot_convert", { name: rowName(warning.row) });
    default:
      return t("warnings.unknown");
  }
}

export function mergeWarningMessage(warning: MergeWarning, mealName: string): string {
  return t("warnings.merge_cannot_convert", { meal: mealName, row: warning.row + 1 });
}
