import type { Ingredient } from "@api/types";

import { searchableName } from "./components/collectionSearch";
import type { Locale } from "./i18n";
import { compareText, ingredientName } from "./ingredientNames";

type IngredientMatch = {
  ingredient: Ingredient;
  /** The name in the current language. */
  name: string;
  /**
   * Set only when the shown name does not hold the typed words, so a row can
   * explain itself: the name in the other language, or a synonym in either.
   */
  via?: { kind: "other_language" | "synonym"; text: string };
};

/** A name as it is compared: without case, accents, or extra spaces. */
const foldName = (name: string) => searchableName(name).trim().replace(/\s+/g, " ");

// Punctuation separates words: "(dry)" holds the word "dry".
const spaced = (folded: string) => ` ${folded.replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;

/** A name, a synonym, or the typed text, in the forms that are compared. */
type Term = { text: string; folded: string; words: string };
type Terms = Record<Locale, { name: Term; synonyms: Term[] }>;

const term = (text: string): Term => {
  const folded = foldName(text);
  return { text, folded, words: spaced(folded) };
};

// Each ingredient is folded once. React Query keeps the object of an ingredient
// that did not change, so typing never folds the list again.
const cache = new WeakMap<Ingredient, Terms>();

function terms(ingredient: Ingredient) {
  let folded = cache.get(ingredient);
  if (!folded) {
    folded = {
      es: { name: term(ingredient.name_es), synonyms: ingredient.synonyms_es.map(term) },
      en: { name: term(ingredient.name_en), synonyms: ingredient.synonyms_en.map(term) },
    };
    cache.set(ingredient, folded);
  }
  return folded;
}

type Test = (name: Term, query: Term) => boolean;
const isText: Test = (name, query) => name.folded === query.folded;
const startsIt: Test = (name, query) => name.words.startsWith(query.words);
const startsLaterWord: Test = (name, query) => name.words.includes(query.words);
/** Every typed word starts some word of the name, in any order. */
const holdsWords: Test = (name, query) =>
  query.words
    .trim()
    .split(" ")
    .every((word) => name.words.includes(` ${word}`));

/** How well an ingredient answers the text, best first, and what matched. */
function match(ingredient: Ingredient, query: Term, locale: Locale) {
  const folded = terms(ingredient);
  const { name: shown, synonyms: ownSynonyms } = folded[locale];
  const { name: other, synonyms: otherSynonyms } = folded[locale === "es" ? "en" : "es"];
  const synonyms = [...ownSynonyms, ...otherSynonyms];
  const tiers: [Term[], Test][] = [
    [[shown], isText],
    [ownSynonyms, isText],
    [[other, ...otherSynonyms], isText],
    [[shown], startsIt],
    [[shown], startsLaterWord],
    [[other], startsIt],
    [[other], startsLaterWord],
    [synonyms, startsIt],
    [synonyms, startsLaterWord],
    [[shown, other, ...synonyms], holdsWords],
  ];
  for (const [rank, [names, test]] of tiers.entries()) {
    const matched = names.find((name) => test(name, query));
    if (!matched) continue;
    const via: IngredientMatch["via"] = holdsWords(shown, query)
      ? undefined
      : { kind: matched === other ? "other_language" : "synonym", text: matched.text };
    return { rank, via };
  }
}

/**
 * The text as if each word were singular: without a final "s", and without a
 * final "es", as long as three letters stay.
 */
function singulars(query: Term) {
  const without = (endings: RegExp) => query.folded.replace(endings, "");
  const forms = [without(/(?<=\p{L}{3})s(?!\p{L})/gu), without(/(?<=\p{L}{3})(es|s)(?!\p{L})/gu)];
  return [...new Set(forms)].filter((form) => form !== query.folded).map(term);
}

/**
 * The ingredient a typed name stands for, as the API resolves a recipe row's
 * name: a listed Spanish name, then a listed English name, then one of the
 * household's own. Synonyms never count.
 */
export function findIngredientByName(ingredients: readonly Ingredient[], name: string) {
  const query = foldName(name);
  if (!query) return;
  return (
    ingredients.find((item) => item.listed && terms(item).es.name.folded === query) ??
    ingredients.find((item) => item.listed && terms(item).en.name.folded === query) ??
    ingredients.find((item) => !item.listed && terms(item).es.name.folded === query)
  );
}

/**
 * The ingredients that answer the text by their names or synonyms, in either
 * language. From best to worst: the shown name is the text; a synonym in the
 * current language is; the other language's name or synonym is; the shown name starts with it, or a later
 * word does; the same for the other language's name; the same for synonyms;
 * every typed word starts some word of one name or synonym. Ties go to the
 * shorter shown name, then alphabetical. When nothing answers, the words are
 * tried as singulars. Blank text matches nothing.
 */
export function searchIngredients(
  ingredients: readonly Ingredient[],
  text: string,
  locale: Locale,
): IngredientMatch[] {
  const typed = term(text);
  if (typed.words === " ") return [];

  function matches(queries: Term[]) {
    return ingredients.flatMap((ingredient) => {
      let best: ReturnType<typeof match>;
      for (const query of queries) {
        const found = match(ingredient, query, locale);
        if (found && (!best || found.rank < best.rank)) best = found;
      }
      return best ? [{ ingredient, name: ingredientName(ingredient, locale), ...best }] : [];
    });
  }

  let found = matches([typed]);
  if (!found.length) found = matches(singulars(typed));
  return found
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.name.length - right.name.length ||
        compareText(left.name, right.name, locale),
    )
    .map(({ ingredient, name, via }) => ({ ingredient, name, via }));
}
