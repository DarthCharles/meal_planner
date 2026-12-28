import { addDays, formatISO, parseISO } from "date-fns";

import type {
  CookbookRecipe,
  Household,
  HouseholdInvitation,
  Ingredient,
  Me,
  Meal,
  MealTypeCatalog,
  Menu,
  PasswordLink,
  Settings,
  ShoppingCategoryCatalog,
  ShoppingList,
  UnitCatalog,
} from "@api/types";

import authenticationContract from "../../../docs/fixtures/authentication.json" with { type: "json" };
import cookbookContract from "../../../docs/fixtures/cookbook.json" with { type: "json" };
import householdContract from "../../../docs/fixtures/household.json" with { type: "json" };
import ingredientContract from "../../../docs/fixtures/ingredients.json" with { type: "json" };
import mealContract from "../../../docs/fixtures/meals.json" with { type: "json" };
import menuContract from "../../../docs/fixtures/menus.json" with { type: "json" };
import realtimeContract from "../../../docs/fixtures/realtime.json" with { type: "json" };
import referenceContract from "../../../docs/fixtures/reference-data.json" with { type: "json" };
import settingsContract from "../../../docs/fixtures/settings.json" with { type: "json" };
import shoppingContract from "../../../docs/fixtures/shared-shopping-list.json" with { type: "json" };
import slotContract from "../../../docs/fixtures/slots.json" with { type: "json" };

// The shared API fixtures are the data the mocked API starts from.
export const contracts = {
  authentication: authenticationContract,
  cookbook: cookbookContract,
  household: householdContract,
  ingredients: ingredientContract,
  meals: mealContract,
  menus: menuContract,
  realtime: realtimeContract,
  reference: referenceContract,
  settings: settingsContract,
  shopping: shoppingContract,
  slots: slotContract,
};

const data = <T>(fixture: { response: { body: unknown } }) =>
  structuredClone((fixture.response.body as { data: T }).data);

export const units = data<UnitCatalog[]>(referenceContract.units);
export const mealTypes = data<MealTypeCatalog[]>(referenceContract.mealTypes);
export const shoppingCategories = data<ShoppingCategoryCatalog[]>(
  referenceContract.shoppingCategories,
);
export const cookbook = () => data<CookbookRecipe[]>(cookbookContract.listExcerpt);
export const meals = () => data<Meal[]>(mealContract.list);
export const archivedMeals = () => data<Meal[]>(mealContract.listArchived);
export const ingredients = () => data<Ingredient[]>(ingredientContract.list);
export const menu = () => data<Menu>(menuContract.show);

export function menuForWeek(weekStart: string, id: number): Menu {
  const start = parseISO(weekStart);
  const dateAt = (offset: number) => formatISO(addDays(start, offset), { representation: "date" });
  const original = menu();

  return {
    ...original,
    id: `0193a1f2-0001-7000-8000-${String(id).padStart(12, "0")}`,
    week_start: weekStart,
    week_end: dateAt(6),
    days: original.days.map((day, index) => ({ ...day, date: dateAt(index) })),
  };
}

export const me = () => data<Me>(authenticationContract.me);
export const household = () => data<Household>(householdContract.read);
export const invitation = () => data<HouseholdInvitation>(householdContract.invite);
export const passwordLink = () => data<PasswordLink>(householdContract.setPasswordLink);
export const settings = () => data<Settings>(settingsContract.read);
/** The fixture checklist: partial, approximate, and package lines, nothing checked. */
export const startedList = () => data<ShoppingList>(shoppingContract.start);

/** The browser's fixed clock: Wednesday of the fixture menu's week. */
export const today = "2026-12-09";
export const menuId = menu().id;

export function mealNamed(name: string) {
  const meal = meals().find((entry) => entry.name === name);
  if (!meal) throw new Error(`No fixture meal named ${name}`);
  return meal;
}

export function ingredientNamed(name: string) {
  const ingredient = ingredients().find((entry) => entry.name_en === name);
  if (!ingredient) throw new Error(`No fixture ingredient named ${name}`);
  return ingredient;
}
