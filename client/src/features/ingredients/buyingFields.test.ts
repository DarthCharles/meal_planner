import { describe, expect, it } from "vitest";

import type { Ingredient } from "@api/types";

import { ingredientFormValues, ingredientPayload, validBuyingNumber } from "./buyingFields";

describe("buying fields", () => {
  it("round-trips a saved ingredient", () => {
    const ingredient = {
      id: "a",
      name: "Tuna",
      shopping_category: "pantry",
      buy_by: "package",
      package_name: "can",
      package_size: "140",
      package_size_unit: "g",
      grams_per_piece: null,
      grams_per_ml: null,
      omit_from_shopping_list: false,
    } as Ingredient;
    expect(ingredientPayload(ingredientFormValues(ingredient))).toEqual({
      name: "Tuna",
      shopping_category: "pantry",
      buy_by: "package",
      package_name: "can",
      package_size: "140",
      package_size_unit: "g",
      grams_per_piece: null,
      grams_per_ml: null,
      omit_from_shopping_list: false,
    });
  });

  it("starts a new ingredient uncategorized, bought by weight", () => {
    expect(ingredientPayload({ ...ingredientFormValues(), name: " Rice " })).toMatchObject({
      name: "Rice",
      shopping_category: "uncategorized",
      buy_by: "weight",
      package_name: null,
    });
  });

  it("accepts positive decimals up to 1000000", () => {
    expect(["1", "0.5", ".25", "1000000"].every(validBuyingNumber)).toBe(true);
    expect(["0", "-1", "1/2", "1e3", "1000001", "abc"].some(validBuyingNumber)).toBe(false);
  });
});
