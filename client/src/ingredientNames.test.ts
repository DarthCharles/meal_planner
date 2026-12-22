import { describe, expect, it } from "vitest";

import { ingredientName, sortByName } from "./ingredientNames";

const named = (name_es: string, name_en: string) => ({ name_es, name_en });

describe("ingredient names", () => {
  it("shows the name of the language", () => {
    expect(ingredientName(named("Tomate", "Tomato"), "es")).toBe("Tomate");
    expect(ingredientName(named("Tomate", "Tomato"), "en")).toBe("Tomato");
  });

  it("sorts by the shown name, ignoring case and accents, without moving the input", () => {
    const items = [named("Elote", "Corn"), named("ejote", "Green bean"), named("Ñame", "Yam")];
    const sorted = (locale: "es" | "en") =>
      sortByName(items, locale).map((item) => ingredientName(item, locale));

    expect(sorted("es")).toEqual(["ejote", "Elote", "Ñame"]);
    expect(sorted("en")).toEqual(["Corn", "Green bean", "Yam"]);
    expect(items[0].name_es).toBe("Elote");
  });

  it("keeps the given order for equal names", () => {
    const items = [
      { ...named("Sal", "Salt"), id: "b" },
      { ...named("sal", "salt"), id: "a" },
    ];
    expect(sortByName(items, "es").map((item) => item.id)).toEqual(["b", "a"]);
  });
});
