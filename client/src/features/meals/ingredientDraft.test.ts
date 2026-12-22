import { describe, expect, it } from "vitest";

import type { Ingredient } from "@api/types";

import type { IngredientRowValues } from "../../types";
import { ingredientFieldForError, recipeRows, rowIngredient } from "./ingredientDraft";

const row = (values: Partial<IngredientRowValues>): IngredientRowValues => ({
  name: "",
  quantity: "",
  unit: "",
  note: "",
  ...values,
});

describe("recipeRows", () => {
  it("sends catalog rows by ID and new ones by name, skipping blank rows", () => {
    const { ingredients, formIndexes } = recipeRows([
      row({}),
      row({ ingredient_id: "a", name: "Onion", quantity: " 1/2 ", unit: "piece", note: " diced " }),
      row({ name: "  Epazote ", quantity: "2", unit: "g" }),
    ]);
    expect(ingredients).toEqual([
      { ingredient_id: "a", quantity: "1/2", unit: "piece", note: "diced" },
      { name: "Epazote", quantity: "2", unit: "g", note: null },
    ]);
    expect(formIndexes).toEqual([1, 2]);
  });
});

describe("ingredientFieldForError", () => {
  it("maps an API row to the form row it came from", () => {
    expect(ingredientFieldForError("ingredients[1].unit", [1, 2])).toEqual({
      index: 2,
      field: "unit",
    });
    expect(ingredientFieldForError("ingredients[0].ingredient_id", [1, 2])).toEqual({
      index: 1,
      field: "name",
    });
    expect(ingredientFieldForError("ingredients[0]", [3])).toEqual({ index: 3, field: "name" });
    expect(ingredientFieldForError("ingredients[5].unit", [1])).toBeUndefined();
    expect(ingredientFieldForError("name", [1])).toBeUndefined();
  });
});

describe("rowIngredient", () => {
  const ingredients = [
    {
      id: "a",
      listed: true,
      name_es: "Cebolla",
      name_en: "Onion",
      synonyms_es: ["Cebolla blanca"],
      synonyms_en: [],
    },
  ] as unknown as Ingredient[];

  it("finds a row's ingredient by ID or by either name, never by a synonym", () => {
    expect(rowIngredient({ ingredient_id: "a", name: "" }, ingredients)?.id).toBe("a");
    expect(rowIngredient({ name: "  ONION " }, ingredients)?.id).toBe("a");
    expect(rowIngredient({ name: "cebolla" }, ingredients)?.id).toBe("a");
    expect(rowIngredient({ name: "Cebolla blanca" }, ingredients)).toBeUndefined();
    expect(rowIngredient({ name: "Onion" }, undefined)).toBeUndefined();
  });
});
