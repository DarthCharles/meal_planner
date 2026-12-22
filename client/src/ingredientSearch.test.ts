import { describe, expect, it } from "vitest";

import type { Ingredient } from "@api/types";

import { findIngredientByName, searchIngredients } from "./ingredientSearch";

function ingredient(
  name_es: string,
  name_en: string,
  { synonyms_es = [] as string[], synonyms_en = [] as string[], listed = true } = {},
): Ingredient {
  return {
    id: `${name_es}:${listed}`,
    listed,
    name_es,
    name_en,
    synonyms_es,
    synonyms_en,
    shopping_category: "uncategorized",
    grams_per_cup: null,
    grams_per_piece: null,
    buying: {
      buy_by: null,
      package_name: null,
      package_size: null,
      package_size_unit: null,
      brand: null,
      grams_per_cup: null,
      grams_per_piece: null,
      omit_from_shopping_list: false,
    },
    recipe_units: [],
    meals: [],
  };
}

const found = (list: Ingredient[], text: string, locale: "es" | "en" = "es") =>
  searchIngredients(list, text, locale).map((match) => match.name);

describe("ingredient search", () => {
  it("ranks by where the text matched, best first", () => {
    const list = [
      ingredient("Tarta de mango", "H", { synonyms_es: ["Pay de kiwi"] }),
      ingredient("Sopa", "I", { synonyms_es: ["Kiwi en sopa"] }),
      ingredient("Ate", "Dried kiwi"),
      ingredient("Jalea", "Kiwi jelly"),
      ingredient("Dulce de kiwi", "C"),
      ingredient("Kiwi dorado", "B"),
      ingredient("Uva china", "D", { synonyms_en: ["Kiwi"] }),
      ingredient("Kiwi", "A"),
    ];
    expect(found(list, "kiwi")).toEqual([
      "Kiwi",
      "Uva china",
      "Kiwi dorado",
      "Dulce de kiwi",
      "Jalea",
      "Ate",
      "Sopa",
      "Tarta de mango",
    ]);
  });

  it("puts an exact name of the other language before a start of the shown one", () => {
    const list = [
      ingredient("Jalapeños en escabeche", "Pickled jalapeños"),
      ingredient("Chile jalapeño", "Jalapeño"),
    ];
    expect(found(list, "jalapeño")).toEqual(["Chile jalapeño", "Jalapeños en escabeche"]);
  });

  it("puts an exact synonym of the current language before the other language", () => {
    const list = [
      ingredient("Tuna", "Prickly pear"),
      ingredient("Atún en lata", "Canned tuna", { synonyms_en: ["Tuna"] }),
    ];
    expect(found(list, "tuna", "en")).toEqual(["Canned tuna", "Prickly pear"]);
    expect(found(list, "tuna")).toEqual(["Tuna", "Atún en lata"]);
  });

  it("finds typed words in any order within one name or synonym, after all else", () => {
    const list = [
      ingredient("Pechuga de pollo", "Chicken breast"),
      ingredient("Pollo", "Chicken", { synonyms_es: ["Pechuga entera"] }),
    ];
    expect(found(list, "pechuga pollo")).toEqual(["Pechuga de pollo"]);
    expect(found(list, "pollo pechuga")).toEqual(["Pechuga de pollo"]);
    expect(searchIngredients(list, "breast chick", "es")[0].via).toEqual({
      kind: "other_language",
      text: "Chicken breast",
    });
    expect(found(list, "pechuga chicken")).toEqual([]);
  });

  it("orders ties by the shorter name, then alphabetically", () => {
    const list = [
      ingredient("Chile verde", "A"),
      ingredient("Chile poblo", "B"),
      ingredient("Chile seco", "C"),
    ];
    expect(found(list, "chile")).toEqual(["Chile seco", "Chile poblo", "Chile verde"]);
  });

  it("tries singulars only when nothing matched", () => {
    const list = [
      ingredient("Pan", "Bread"),
      ingredient("Panela", "Fresh cheese"),
      ingredient("Leche", "Milk"),
      ingredient("Lechuga", "Lettuce"),
      ingredient("Cebolla morada", "Red onion"),
      ingredient("Frijol negro", "Black bean"),
      ingredient("Nueces", "Walnuts"),
    ];
    expect(found(list, "panes")[0]).toBe("Pan");
    expect(found(list, "leches")[0]).toBe("Leche");
    expect(found(list, "cebollas moradas")).toEqual(["Cebolla morada"]);
    expect(found(list, "frijoles negros")).toEqual(["Frijol negro"]);
    expect(found(list, "nueces")).toEqual(["Nueces"]);
  });

  it("ignores accents, case, spaces, and punctuation between words", () => {
    const list = [
      ingredient("Atún en lata", "Canned tuna"),
      ingredient("Frijol (seco)", "Dry beans"),
    ];
    expect(found(list, "  ATUN   en ")).toEqual(["Atún en lata"]);
    expect(found(list, "atun, en-lata")).toEqual(["Atún en lata"]);
    expect(found(list, "seco")).toEqual(["Frijol (seco)"]);
  });

  it("matches the start of words only, and nothing for blank text", () => {
    const list = [ingredient("Cebolla", "Onion")];
    expect(found(list, "bolla")).toEqual([]);
    expect(found(list, "   ")).toEqual([]);
    expect(found(list, "-")).toEqual([]);
  });

  it("explains a match only when the shown name does not hold the text", () => {
    const list = [
      ingredient("Ejote", "Green bean", { synonyms_es: ["Judía verde"], synonyms_en: ["Haricot"] }),
      ingredient("Chile jalapeño", "Jalapeño"),
    ];
    const via = (text: string, locale: "es" | "en" = "es") =>
      searchIngredients(list, text, locale)[0]?.via;

    expect(via("ejo")).toBeUndefined();
    expect(via("jalapeño")).toBeUndefined();
    expect(via("green")).toEqual({ kind: "other_language", text: "Green bean" });
    expect(via("judia")).toEqual({ kind: "synonym", text: "Judía verde" });
    expect(via("haricot")).toEqual({ kind: "synonym", text: "Haricot" });
    expect(via("ejo", "en")).toEqual({ kind: "other_language", text: "Ejote" });
  });

  it("finds an existing name in either language, listed first, never by synonym", () => {
    const own = ingredient("Chive", "Chive", { listed: false });
    const list = [own, ingredient("Cebollín", "Chive", { synonyms_es: ["Ciboulette"] })];

    expect(findIngredientByName(list, " cebollin ")?.name_es).toBe("Cebollín");
    expect(findIngredientByName(list, "CHIVE")?.listed).toBe(true);
    expect(findIngredientByName([own], "chive")).toBe(own);
    expect(findIngredientByName(list, "ciboulette")).toBeUndefined();
    expect(findIngredientByName(list, "")).toBeUndefined();
  });
});
