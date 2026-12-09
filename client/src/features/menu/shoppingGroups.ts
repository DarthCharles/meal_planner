import type { ShoppingCategoryCatalog, ShoppingCategoryCode } from "@api/types";

type Line = { name: string; ingredient_id: string | null; shopping_category: ShoppingCategoryCode };

/** Lines grouped by category in catalog order, each group sorted by name for `locale`. */
export function groupShoppingLines<T extends Line>(
  categories: ShoppingCategoryCatalog[],
  lines: T[],
  locale: string,
) {
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return [...categories]
    .sort((left, right) => left.position - right.position)
    .map(({ code }) => ({
      code,
      items: lines
        .filter((line) => line.shopping_category === code)
        .sort(
          (left, right) =>
            collator.compare(left.name, right.name) ||
            (left.ingredient_id ?? "").localeCompare(right.ingredient_id ?? ""),
        ),
    }))
    .filter(({ items }) => items.length > 0);
}
