import { describe, expect, it } from "vitest";

import type { Ingredient } from "@api/types";

import type { IngredientRowValues } from "../../types";
import { formFieldForError, normalizeName, recipeRows, rowIngredient } from "./ingredientDraft";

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

describe("formFieldForError", () => {
  it("maps an API row to the form row it came from", () => {
    expect(formFieldForError("ingredients[1].unit", [1, 2])).toBe("ingredients.2.unit");
    expect(formFieldForError("ingredients[0].ingredient_id", [1, 2])).toBe("ingredients.1.name");
    expect(formFieldForError("ingredients[0]", [3])).toBe("ingredients.3.name");
    expect(formFieldForError("ingredients[5].unit", [1])).toBeUndefined();
    expect(formFieldForError("name", [1])).toBeUndefined();
  });
});

describe("rowIngredient", () => {
  const catalog = [{ id: "a", name: "Jalapeño" }] as Ingredient[];

  it("finds a row's ingredient by ID or by a normalized name", () => {
    expect(rowIngredient({ ingredient_id: "a", name: "" }, catalog)?.id).toBe("a");
    expect(rowIngredient({ name: "  JALAPENO " }, catalog)?.id).toBe("a");
    expect(rowIngredient({ name: "Serrano" }, catalog)).toBeUndefined();
  });

  it("normalizes accents, case, and spaces", () => {
    expect(normalizeName("  Chile   Ancho  Ñ ")).toBe("chile ancho n");
  });
});
