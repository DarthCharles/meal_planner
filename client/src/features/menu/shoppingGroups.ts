import type { ShoppingCategoryCatalog, ShoppingCategoryCode } from "@api/types";

import type { Locale } from "../../i18n";
import { sortByName } from "../../ingredientNames";

type Line = { name_es: string; name_en: string; shopping_category: ShoppingCategoryCode };

/** Lines grouped by category in catalog order, each group sorted by the shown name. */
export function groupShoppingLines<T extends Line>(
  categories: ShoppingCategoryCatalog[],
  lines: T[],
  locale: Locale,
) {
  return [...categories]
    .sort((left, right) => left.position - right.position)
    .map(({ code }) => ({
      code,
      items: sortByName(
        lines.filter((line) => line.shopping_category === code),
        locale,
      ),
    }))
    .filter(({ items }) => items.length > 0);
}
