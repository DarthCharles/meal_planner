import { afterEach, describe, expect, it } from "vitest";

import { AccessTokenError, ApiError, NetworkError } from "../api";
import { setLocale, t, type TranslationKey, unitLabel } from ".";
import {
  errorCodes,
  errorMessage,
  fieldErrorCodes,
  fieldErrorMessage,
  fieldErrorMessages,
  recipeWarningCodes,
  recipeWarningMessage,
} from "./apiMessages";
import { en } from "./en";
import { es } from "./es";

afterEach(() => setLocale("en"));

type Tree = { [key: string]: string | Tree };
function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value]] : leaves(value, `${prefix}${key}.`),
  );
}

describe("catalogs", () => {
  it("give every English message a Spanish one with the same placeholders", () => {
    const spanish = new Map(leaves(es as Tree));
    const placeholders = (text: string) =>
      [...text.matchAll(/%\{(\w+)\}/g)].map((m) => m[1].toLowerCase()).sort();
    for (const [key, text] of leaves(en as Tree)) {
      expect(spanish.has(key), key).toBe(true);
      expect(placeholders(spanish.get(key)!), key).toEqual(placeholders(text));
    }
  });

  it.each(["en", "es"] as const)(
    "word every error, field error, and warning code in %s",
    (locale) => {
      setLocale(locale);
      for (const code of errorCodes) {
        expect(t(`errors.${code}`, { count: 2 })).not.toMatch(/translation missing/);
      }
      for (const code of fieldErrorCodes) {
        const count = code === "in" ? { min: 1, max: 100 } : 2;
        expect(fieldErrorMessage({ code, count })).not.toMatch(/translation missing|%\{/);
      }
      for (const code of recipeWarningCodes) {
        expect(t(`warnings.${code}` as TranslationKey)).not.toMatch(/translation missing/);
      }
    },
  );

  it.each([
    ["en", en],
    ["es", es],
  ] as const)("say it in household words in %s", (_, catalog) => {
    for (const [key, text] of leaves(catalog as Tree)) {
      expect(text, key).not.toMatch(
        /catalog|catálogo|equivalen|buying answer|\blisted\b|jitomate/i,
      );
    }
  });

  it("capitalizes the value of a capitalized placeholder", () => {
    setLocale("es");
    expect(t("ingredients.buying.package_summary", { size: "1 kg", package: "bolsa" })).toBe(
      "Bolsa de 1 kg",
    );
  });

  it("picks plural forms by language", () => {
    expect(t("shopping_list.people", { count: 1 })).toBe("For 1 person");
    expect(t("shopping_list.people", { count: 2 })).toBe("For 2 people");
    setLocale("es");
    expect(t("shopping_list.people", { count: 1 })).toBe("Para 1 persona");
    expect(t("shopping_list.people", { count: 0 })).toBe("Para 0 personas");
  });

  it("names units in singular and plural", () => {
    expect(unitLabel("teaspoon", 1)).toBe("teaspoon");
    expect(unitLabel("teaspoon", 3)).toBe("teaspoons");
    expect(unitLabel("package", 2, "box")).toBe("boxes");
    setLocale("es");
    expect(unitLabel("piece", 1)).toBe("pieza");
    expect(unitLabel("package", 2, "bag")).toBe("bolsas");
  });
});

describe("API messages", () => {
  it.each([
    ["en", en.errors.account_required],
    ["es", es.errors.account_required],
  ] as const)("words an account denial in %s", (locale, message) => {
    setLocale(locale);
    expect(errorMessage(new ApiError(403, "account_required"))).toBe(message);
  });

  it.each(["en", "es"] as const)("words authentication failures in %s", (locale) => {
    setLocale(locale);
    const messages = (locale === "en" ? en : es).errors;
    expect(errorMessage(new ApiError(401, "unauthenticated"))).toBe(messages.unauthenticated);
    expect(errorMessage(new ApiError(503, "authentication_unavailable"))).toBe(
      messages.authentication_unavailable,
    );
    expect(errorMessage(new AccessTokenError())).toBe(messages.authentication_unavailable);
  });

  it.each([
    [403, "owner_required"],
    [404, "member_not_found"],
    [409, "email_taken"],
    [409, "cannot_remove_self"],
    [409, "member_joined"],
    [503, "account_service_unavailable"],
    [422, "validation_failed"],
  ] as const)("words household error %i %s in each language", (status, code) => {
    setLocale("en");
    expect(errorMessage(new ApiError(status, code))).toBe(en.errors[code]);
    setLocale("es");
    expect(errorMessage(new ApiError(status, code))).toBe(es.errors[code]);
  });

  it.each(["en", "es"] as const)("words invitation field errors in %s", (locale) => {
    setLocale(locale);
    const { field_errors } = locale === "en" ? en : es;
    const error = new ApiError(422, "validation_failed", {
      email: [{ code: "invalid" }],
      name: [{ code: "too_long", count: 300 }],
    });
    expect(fieldErrorMessages(error)).toEqual({
      email: field_errors.invalid,
      name: field_errors.too_long.replace("%{count}", "300"),
    });
  });

  it("words a coded error, a network failure, and anything else", () => {
    expect(errorMessage(new ApiError(404, "menu_not_found", {}, {}))).toBe(
      "This menu no longer exists.",
    );
    expect(errorMessage(new NetworkError())).toBe("Could not connect. Please try again.");
    expect(errorMessage(new Error("boom"))).toBe("Something went wrong. Please try again.");
    expect(errorMessage(new ApiError(500, "something_new", {}, {}))).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("uses the caller's fallback while preserving coded authentication messages", () => {
    const fallback = "shopping_list.check_unsaved";
    expect(errorMessage(new NetworkError(), fallback)).toBe(t(fallback));
    expect(errorMessage(new ApiError(500, "something_new"), fallback)).toBe(t(fallback));
    expect(errorMessage(new ApiError(503, "authentication_unavailable"), fallback)).toBe(
      t("errors.authentication_unavailable"),
    );
  });

  it("words insufficient_meals from its details", () => {
    const error = new ApiError(
      422,
      "insufficient_meals",
      {},
      {
        meal_types: ["breakfast", "dinner"],
        available: 1,
      },
    );
    expect(errorMessage(error)).toBe(
      "Not enough recipes to plan the week: each day needs 2 different recipes for Breakfast and Dinner, and only 1 fit. Add more.",
    );
    const single = new ApiError(
      422,
      "insufficient_meals",
      {},
      {
        meal_types: ["breakfast"],
        available: 0,
      },
    );
    expect(errorMessage(single)).toBe(
      "Not enough recipes to plan the week. Add a recipe for Breakfast.",
    );
  });

  it("words invalid_swap by its reason", () => {
    const error = new ApiError(422, "invalid_swap", {}, { reason: "same_day" });
    expect(errorMessage(error)).toBe("Swaps must be between different days.");
  });

  it("maps validation errors to fields", () => {
    const error = new ApiError(
      422,
      "validation_failed",
      { name: [{ code: "taken" }], servings: [{ code: "in", count: { min: 1, max: 100 } }] },
      {},
    );
    expect(fieldErrorMessages(error)).toEqual({
      name: "That name is already in use.",
      servings: "Enter a whole number from 1 to 100.",
    });
    expect(fieldErrorMessages(new NetworkError())).toEqual({});
  });

  it("names the rows a recipe warning points at", () => {
    const rowName = (row: number) => ["Onion", "Rice"][row];
    expect(recipeWarningMessage({ code: "duplicate_ingredient", rows: [0, 2] }, rowName)).toContain(
      "Onion",
    );
    expect(recipeWarningMessage({ code: "unlikely_amount", row: 1 }, rowName)).toBe(
      "Check the amount of Rice; it is unusually large or small.",
    );
  });
});
