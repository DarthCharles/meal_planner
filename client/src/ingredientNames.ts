import { formatLocale, type Locale } from "./i18n";

/** Anything the API names in both languages: ingredients, recipe rows, shopping lines. */
type Named = { name_es: string; name_en: string };

export const ingredientName = (item: Named, locale: Locale) =>
  locale === "es" ? item.name_es : item.name_en;

const collators = new Map<Locale, Intl.Collator>();

/** Alphabetical order in the locale, ignoring case and accents. */
export function compareText(left: string, right: string, locale: Locale) {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(formatLocale(locale), { sensitivity: "base" });
    collators.set(locale, collator);
  }
  return collator.compare(left, right);
}

/**
 * A copy sorted by the shown name. The API sorts by `name_en`, then ID; equal
 * names keep that order.
 */
export function sortByName<T extends Named>(items: readonly T[], locale: Locale): T[] {
  return [...items].sort((left, right) =>
    compareText(ingredientName(left, locale), ingredientName(right, locale), locale),
  );
}
