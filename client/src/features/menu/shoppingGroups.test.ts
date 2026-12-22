import { describe, expect, it } from "vitest";

import type { ShoppingCategoryCatalog } from "@api/types";

import { groupShoppingLines } from "./shoppingGroups";

const categories: ShoppingCategoryCatalog[] = [
  { code: "pantry", position: 1 },
  { code: "produce", position: 0 },
  { code: "frozen", position: 2 },
];
const line = (name_en: string, name_es: string, shopping_category: "pantry" | "produce") => ({
  name_en,
  name_es,
  shopping_category,
});

describe("groupShoppingLines", () => {
  const lines = [
    line("Rice", "Arroz", "pantry"),
    line("Apple", "Manzana", "produce"),
    line("Zucchini", "Calabacita", "produce"),
  ];

  it("orders groups by catalog position and drops empty ones", () => {
    const groups = groupShoppingLines(categories, lines, "en");
    expect(groups.map((group) => group.code)).toEqual(["produce", "pantry"]);
  });

  it("sorts each group by the name shown in the language", () => {
    const names = (locale: "en" | "es") =>
      groupShoppingLines(categories, lines, locale)[0].items.map((item) => item.name_en);
    expect(names("en")).toEqual(["Apple", "Zucchini"]);
    expect(names("es")).toEqual(["Zucchini", "Apple"]);
  });
});
