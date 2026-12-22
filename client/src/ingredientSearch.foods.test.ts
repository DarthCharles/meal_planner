import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { Ingredient } from "@api/types";

import type { Locale } from "./i18n";
import { searchIngredients } from "./ingredientSearch";

// The committed food list, with the fields the search reads.
function foods() {
  const [header, ...rows] = readFileSync(new URL("../../db/foods.csv", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map((row) =>
      [...row.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map(([, cell]) =>
        cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell,
      ),
    );
  return rows.map((row) => {
    const value = (column: string) => row[header.indexOf(column)];
    const list = (column: string) => value(column).split(";").filter(Boolean);
    return {
      listed: true,
      name_es: value("es"),
      name_en: value("en"),
      synonyms_es: list("synonyms_es"),
      synonyms_en: list("synonyms_en"),
    } as Ingredient;
  });
}

/** What is typed, and the food that has to be offered first. */
const cases: [Locale, string, string][] = [
  // Words in another order, or without "de".
  ["es", "pechuga pollo", "Pechuga de pollo"],
  ["es", "aceite oliva", "Aceite de oliva"],
  ["es", "harina trigo", "Harina de trigo"],
  ["es", "carne res", "Carne de res"],
  ["es", "leche coco", "Leche de coco"],
  ["es", "jamon pavo", "Jamón de pavo"],
  ["es", "pan caja", "Pan de caja"],
  ["es", "jugo limon", "Jugo de limón"],
  ["es", "caldo pollo", "Caldo de pollo"],
  ["es", "salsa tomate", "Salsa de tomate"],
  ["es", "atun agua", "Atún en lata"],
  ["es", "oaxaca queso", "Queso Oaxaca"],
  ["es", "verde chile", "Chile Anaheim"],
  ["en", "beef ground", "Ground beef"],
  // A synonym of the current language before the other language's name.
  ["en", "tuna", "Canned tuna in water"],
  // The whole of another name before a start of a shown one.
  ["es", "jalapeño", "Chile jalapeño"],
  // Plurals.
  ["es", "quesos", "Queso"],
  ["es", "cebollas moradas", "Cebolla morada"],
  ["es", "lechugas", "Lechuga"],
  ["es", "leches", "Leche"],
  ["es", "panes", "Pan"],
  ["es", "pollos", "Pollo"],
  ["es", "chorizos", "Chorizo"],
  ["es", "tocinos", "Tocino"],
  ["es", "aguas", "Agua"],
  ["es", "cocos", "Coco"],
  ["es", "mantequillas", "Mantequilla"],
  ["es", "mayonesas", "Mayonesa"],
  ["es", "cervezas", "Cerveza"],
  ["es", "pastas", "Pasta"],
  // A word for a whole group offers its plainest food.
  ["es", "harina", "Harina de trigo"],
  ["es", "aceite", "Aceite vegetal"],
  ["en", "flour", "All-purpose flour"],
  ["en", "oil", "Vegetable oil"],
  ["es", "pechuga", "Pechuga de pollo"],
  ["es", "pimienta", "Pimienta negra"],
  ["es", "chile", "Chile serrano"],
  ["es", "calabaza", "Calabacita"],
  ["es", "chile verde", "Chile Anaheim"],
  ["es", "chile california", "Chile Anaheim"],
  ["es", "pulpa bola", "Pulpa bola"],
  ["es", "bola de res", "Pulpa bola"],
];

describe("searching the food list", () => {
  const list = foods();

  it.each(cases)("in %s offers %s -> %s first", (locale, typed, first) => {
    expect(searchIngredients(list, typed, locale)[0]?.name).toBe(first);
  });
});
