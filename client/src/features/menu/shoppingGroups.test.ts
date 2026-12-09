import { describe, expect, it } from "vitest";

import type { ShoppingCategoryCatalog } from "@api/types";

import { groupShoppingLines } from "./shoppingGroups";

const categories: ShoppingCategoryCatalog[] = [
  { code: "pantry", position: 1 },
  { code: "produce", position: 0 },
  { code: "frozen", position: 2 },
];
const line = (
  name: string,
  shopping_category: "pantry" | "produce",
  ingredient_id: string | null,
) => ({
  name,
  shopping_category,
  ingredient_id,
});

describe("groupShoppingLines", () => {
  it("orders groups by catalog position, drops empty ones, and sorts names", () => {
    const groups = groupShoppingLines(
      categories,
      [
        line("rice", "pantry", "3"),
        line("Zucchini", "produce", "1"),
        line("Apple", "produce", "2"),
      ],
      "en-US",
    );
    expect(groups.map((group) => group.code)).toEqual(["produce", "pantry"]);
    expect(groups[0].items.map((item) => item.name)).toEqual(["Apple", "Zucchini"]);
  });

  it("sorts accented names by the language and breaks ties by ingredient", () => {
    const groups = groupShoppingLines(
      categories,
      [line("Ñame", "produce", "1"), line("Nopal", "produce", "2"), line("nopal", "produce", "0")],
      "es-MX",
    );
    expect(groups[0].items.map((item) => item.ingredient_id)).toEqual(["0", "2", "1"]);
  });
});
