import { afterEach, describe, expect, it } from "vitest";

import { setLocale } from "../../i18n";
import {
  formatAmount,
  formatRecipeAmount,
  formatRecipeQuantity,
  parseQuantity,
  recipeQuantityDraft,
  stepQuantity,
  validQuantity,
} from "./quantity";

afterEach(() => setLocale("en"));

describe("parseQuantity", () => {
  it.each([
    ["2", 2],
    ["0.125", 0.125],
    [".5", 0.5],
    ["1/3", 1 / 3],
    ["1 1/2", 1.5],
    ["½", 0.5],
    ["1½", 1.5],
    ["2 ¾", 2.75],
    [" 3 ", 3],
  ])("reads %j", (text, value) => expect(parseQuantity(text)).toBeCloseTo(value, 9));

  it.each(["", "abc", "1/0", "1/1001", "1.1234567", "-1", "1,5", "½½", "1e3"])(
    "rejects %j",
    (text) => expect(parseQuantity(text)).toBeNaN(),
  );
});

describe("validQuantity", () => {
  it("accepts amounts above 0 and up to 1000000", () => {
    expect(validQuantity("0.000001")).toBe(true);
    expect(validQuantity("1000000")).toBe(true);
  });

  it("rejects zero, larger amounts, and text", () => {
    expect(validQuantity("0")).toBe(false);
    expect(validQuantity("1000000.5")).toBe(false);
    expect(validQuantity("some")).toBe(false);
  });
});

describe("recipe quantities", () => {
  it("shows fractions as characters for kitchen units", () => {
    expect(formatRecipeQuantity("0.5", "cup")).toBe("½");
    expect(formatRecipeQuantity("1.25", "tablespoon")).toBe("1¼");
    expect(formatRecipeQuantity("1/3", "g")).toBe("⅓");
  });

  it("keeps decimals for metric units and fractions without a character", () => {
    expect(formatRecipeQuantity("0.125", "kg")).toBe("0.125");
    expect(formatRecipeQuantity("1500", "g")).toBe("1,500");
    expect(formatRecipeQuantity("2/7", "cup")).toBe("2/7");
  });

  it("starts the form with the kitchen form or the saved text", () => {
    expect(recipeQuantityDraft("0.5", "piece")).toBe("½");
    expect(recipeQuantityDraft("0.3", "piece")).toBe("0.3");
    expect(recipeQuantityDraft("250", "g")).toBe("250");
  });

  it("names the unit by amount and package name", () => {
    expect(formatRecipeAmount("1", "cup")).toBe("1 cup");
    expect(formatRecipeAmount("2", "package", "can")).toBe("2 cans");
    expect(formatRecipeAmount("1", "package", null)).toBe("1 package");
    expect(formatRecipeAmount("1/3", "cup")).toBe("⅓ cup");
    expect(formatRecipeAmount("1.5", "cup")).toBe("1½ cups");
  });

  it("formats in the selected language", () => {
    setLocale("es");
    expect(formatRecipeAmount("2", "tablespoon")).toBe("2 cucharadas");
    expect(formatRecipeAmount("1", "package", "jar")).toBe("1 frasco");
  });
});

describe("formatAmount", () => {
  it.each([
    ["g", undefined, "1 g", "2 g", "1 g", "2 g"],
    ["kg", undefined, "1 kg", "2 kg", "1 kg", "2 kg"],
    ["ml", undefined, "1 ml", "2 ml", "1 ml", "2 ml"],
    ["l", undefined, "1 l", "2 l", "1 l", "2 l"],
    ["teaspoon", undefined, "1 teaspoon", "2 teaspoons", "1 cucharadita", "2 cucharaditas"],
    ["tablespoon", undefined, "1 tablespoon", "2 tablespoons", "1 cucharada", "2 cucharadas"],
    ["cup", undefined, "1 cup", "2 cups", "1 taza", "2 tazas"],
    ["piece", undefined, "1 piece", "2 pieces", "1 pieza", "2 piezas"],
    ["package", null, "1 package", "2 packages", "1 envase", "2 envases"],
    ["package", "jar", "1 jar", "2 jars", "1 frasco", "2 frascos"],
    ["package", "can", "1 can", "2 cans", "1 lata", "2 latas"],
    ["package", "bag", "1 bag", "2 bags", "1 bolsa", "2 bolsas"],
    ["package", "bottle", "1 bottle", "2 bottles", "1 botella", "2 botellas"],
    ["package", "box", "1 box", "2 boxes", "1 caja", "2 cajas"],
    ["package", "package", "1 package", "2 packages", "1 paquete", "2 paquetes"],
  ])("names one and two of %s %s in both languages", (unit, name, one, two, uno, dos) => {
    expect([formatAmount("1", unit, name), formatAmount("2", unit, name)]).toEqual([one, two]);
    setLocale("es");
    expect([formatAmount("1", unit, name), formatAmount("2", unit, name)]).toEqual([uno, dos]);
  });

  it("writes kitchen measures with fractions, singular up to one", () => {
    expect(formatAmount("0.5", "cup")).toBe("½ cup");
    expect(formatAmount("0.333", "cup")).toBe("⅓ cup");
    expect(formatAmount("0.667", "tablespoon")).toBe("⅔ tablespoon");
    expect(formatAmount("1.5", "cup")).toBe("1½ cups");
    expect(formatAmount("0.3", "teaspoon")).toBe("0.3 teaspoon");
    setLocale("es");
    expect(formatAmount("0.25", "cup")).toBe("¼ taza");
    expect(formatAmount("2.5", "piece")).toBe("2½ piezas");
  });

  it("keeps metric amounts decimal, to three places", () => {
    expect(formatAmount("0.5", "kg")).toBe("0.5 kg");
    expect(formatAmount("5.04", "l")).toBe("5.04 l");
    expect(formatAmount("0.3333", "kg")).toBe("0.333 kg");
    expect(formatAmount("1500", "ml")).toBe("1,500 ml");
  });
});

describe("stepQuantity", () => {
  it.each([
    ["piece", "2", "3"],
    ["package", "2", "3"],
    ["teaspoon", "2", "3"],
    ["tablespoon", "2", "3"],
    ["g", "600", "650"],
    ["ml", "100", "150"],
    ["cup", "½", "¾"],
    ["kg", "0.2", "0.3"],
    ["l", "0.2", "0.3"],
  ])("steps %s in both directions without changing the unit", (unit, before, after) => {
    expect(stepQuantity(before, unit, 1)).toBe(after);
    expect(stepQuantity(after, unit, -1)).toBe(before);
  });

  it("keeps fractional amounts exact after stepping", () => {
    expect(stepQuantity("⅓", "cup", 1)).toBe("7/12");
    expect(stepQuantity("7/12", "cup", -1)).toBe("⅓");
    expect(stepQuantity("2/7", "piece", 1)).toBe("9/7");
  });

  it.each([
    ["g", "½", "50.5"],
    ["ml", "1/2", "50.5"],
    ["kg", "½", "0.6"],
    ["l", "1/3", "0.433333"],
  ])("steps metric %s to a decimal even when the input is a fraction", (unit, before, after) => {
    expect(stepQuantity(before, unit, 1)).toBe(after);
  });

  it("starts an empty amount at one step and leaves invalid values available for correction", () => {
    expect(stepQuantity("", "g", 1)).toBe("50");
    expect(stepQuantity("1", "piece", -1)).toBeUndefined();
    expect(stepQuantity("1000000", "piece", 1)).toBeUndefined();
    expect(stepQuantity("1/0", "cup", 1)).toBeUndefined();
  });
});
