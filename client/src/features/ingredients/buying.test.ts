import { describe, expect, it } from "vitest";

import type { Ingredient, IngredientBuying } from "@api/types";

import { setLocale, t } from "../../i18n";
import {
  buyingFormValues,
  buyingPayload,
  buyingSummary,
  inKitchen,
  validBuyingNumber,
} from "./buying";

const unanswered: IngredientBuying = {
  buy_by: null,
  package_name: null,
  package_size: null,
  package_size_unit: null,
  brand: null,
  grams_per_cup: null,
  grams_per_piece: null,
  omit_from_shopping_list: false,
};
const bag: IngredientBuying = {
  ...unanswered,
  buy_by: "package",
  package_name: "bag",
  package_size: "1",
  package_size_unit: "kg",
  brand: "Verde Valle",
  grams_per_cup: "200",
};

describe("buying conversions", () => {
  it("starts an unanswered ingredient with no choice", () => {
    expect(buyingFormValues(unanswered).choice).toBe("");
  });

  it("round-trips a saved package", () => {
    expect(buyingPayload(buyingFormValues(bag), bag)).toEqual(bag);
  });

  it("drops the package of another choice and trims text", () => {
    const values = { ...buyingFormValues(bag), choice: "weight" as const, brand: "  " };
    expect(buyingPayload(values, bag)).toEqual({
      ...unanswered,
      buy_by: "weight",
      grams_per_cup: "200",
    });
  });

  it("keeps the previous answer when left off the list", () => {
    const values = {
      ...buyingFormValues(bag),
      choice: "omit" as const,
      package_size: "5",
      grams_per_cup: "",
    };
    expect(buyingPayload(values, bag)).toEqual({
      ...bag,
      grams_per_cup: null,
      omit_from_shopping_list: true,
    });
    expect(buyingFormValues({ ...bag, omit_from_shopping_list: true }).choice).toBe("omit");
  });

  it("accepts positive decimals up to 1000000", () => {
    expect(["1", "0.5", ".25", "1000000"].every(validBuyingNumber)).toBe(true);
    expect(["0", "-1", "1/2", "1,5", "1e3", "1000001", "abc"].some(validBuyingNumber)).toBe(false);
  });
});

describe("kitchen", () => {
  const listed = { listed: true, meals: [], buying: unanswered } as unknown as Ingredient;

  it("holds what has recipes, any answer, or was added by the household", () => {
    expect(inKitchen(listed)).toBe(false);
    expect(inKitchen({ ...listed, listed: false })).toBe(true);
    expect(inKitchen({ ...listed, meals: [{ id: "a", name: "Soup" }] })).toBe(true);
    expect(inKitchen({ ...listed, buying: { ...unanswered, brand: "La Costeña" } })).toBe(true);
    expect(inKitchen({ ...listed, buying: { ...unanswered, omit_from_shopping_list: true } })).toBe(
      true,
    );
  });

  it("summarizes an answer, and says nothing without one", () => {
    setLocale("en");
    expect(buyingSummary(unanswered, t)).toBeUndefined();
    expect(buyingSummary(bag, t)).toBe("1 kg bag");
    expect(buyingSummary({ ...bag, omit_from_shopping_list: true }, t)).toBe("Not on the list");
  });
});
