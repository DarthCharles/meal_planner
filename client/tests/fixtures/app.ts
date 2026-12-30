import type { BrowserContext, Page, Request, Route, WebSocketRoute } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import { addDays, formatISO, parseISO, startOfISOWeek } from "date-fns";

import type {
  CookbookCopies,
  CookbookRecipe,
  Home,
  Household,
  HouseholdMember,
  Ingredient,
  IngredientBuying,
  Me,
  Meal,
  MealIngredient,
  MealTypeCode,
  Menu,
  MenuSummary,
  Settings,
  ShoppingCategoryCode,
  ShoppingLine,
  ShoppingList,
  ShoppingListItem,
  ShoppingListPreview,
  SlotOptions,
  UnitCode,
  WeekdayName,
} from "@api/types";

import type { RecipeWarning } from "../../src/types";
import * as data from "./data";

const ORIGIN = "http://127.0.0.1:4173";
const LOGOUT = new URL(data.contracts.authentication.signOut.response.body.data.sign_out_url);
const weekdays: WeekdayName[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | "abort";
type Matcher = { method: string; path: string | RegExp };
type Override = Matcher & { reply: Reply | ((request: Request) => Reply); times: number };
type Hold = Matcher & { released: Promise<void>; reached: () => void };
export type LoggedRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
};

export type MockApi = {
  meals: Meal[];
  cookbookCopies: Map<string, string>;
  cookbookRecipes: CookbookRecipe[];
  startEmptyHousehold(): void;
  ingredients: Ingredient[];
  /** Menus as saved; slots are filled with the current meals on each read. */
  menus: Menu[];
  settings: Settings;
  me: Me;
  household: Household;
  /** Whether the browser holds a valid session. Without one the API answers 401. */
  signedIn: boolean;
  shoppingLists: Record<string, ShoppingList>;
  /** Warnings the next meal save returns. */
  mealWarnings: RecipeWarning[];
  /**
   * Every API request and visit to Auth0's logout address, in order. API paths are
   * relative to the `/api` base path.
   */
  requests: LoggedRequest[];
  /** Makes every request fail as if the network were down. */
  unavailable: boolean;
  /**
   * Answers matching requests with `reply` instead of the mock's own, `times` times or,
   * by default, until `stop` is called. React may abort and repeat a first read.
   */
  override(
    method: string,
    path: string | RegExp,
    reply: Override["reply"],
    times?: number,
  ): { stop: () => void };
  /**
   * Holds every matching request until `release` is called. Playwright cannot query a
   * page while its own navigation is held.
   */
  hold(method: string, path: string | RegExp): { reached: Promise<void>; release: () => void };
  calls(method: string, path: string | RegExp): LoggedRequest[];
  cable: Cable;
};

export type Cable = {
  /** Sends a checklist event to every subscription for its menu. */
  send(event: { type: string; menu_id: string; [field: string]: unknown }): void;
  subscriptions(): { menu_id: string }[];
  tickets(): (string | null)[];
  disconnect(reason?: "remote"): Promise<void>;
};

const matches = (matcher: Matcher, method: string, path: string) =>
  matcher.method === method &&
  (typeof matcher.path === "string" ? matcher.path === path : matcher.path.test(path));

let serial = 1000;
const newId = () => `0193a1f2-0000-7000-8000-${String(serial++).padStart(12, "0")}`;
const dateKey = (date: Date) => formatISO(date, { representation: "date" });
const normalize = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const decimal = (value: number) => String(Number(value.toFixed(3)));
/** Names compare without case, accents, or extra spaces, in the API's order. */
const compareNames = (left: string, right: string) => {
  const [a, b] = [normalize(left), normalize(right)];
  if (a === b) return 0;
  return a < b ? -1 : 1;
};
const fractions: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};

/** A quantity as the API reads it, or `NaN`. */
function quantityValue(text: string) {
  const glyph = text.match(/^(\d+)?\s*([¼½¾⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])$/);
  if (glyph) return Number(glyph[1] ?? 0) + fractions[glyph[2]];
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]);
  return /^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(text) ? Number(text) : NaN;
}

/** A recipe quantity as the API stores it: a decimal when exact, otherwise a fraction. */
function storedQuantity(text: string) {
  const value = quantityValue(text.trim());
  if (Number.isInteger(value * 1_000_000)) return String(value);
  const thirds = Math.round(value * 3);
  return `${thirds}/3`;
}

type Fields = Record<string, { code: string; [data: string]: unknown }[]>;

const invalid = (fields: Fields): Reply => ({
  status: 422,
  body: { error: { code: "validation_failed", fields } },
});
const fieldError = (field: string, code: string, count?: unknown) =>
  invalid({ [field]: [{ code, ...(count !== undefined ? { count } : {}) }] });
const error = (status: number, code: string, details?: unknown): Reply => ({
  status,
  body: { error: { code, ...(details ? { details } : {}) } },
});
const validCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100;

function createApi(): Omit<MockApi, "cable"> & {
  overrides: Override[];
  holds: Hold[];
  issuedTickets: Map<string, Page>;
} {
  const overrides: Override[] = [];
  const holds: Hold[] = [];
  const api = {
    meals: [...data.meals(), ...data.archivedMeals()],
    cookbookCopies: new Map(
      data.cookbook().flatMap(({ code, meal_id }) => (meal_id ? [[code, meal_id] as const] : [])),
    ),
    cookbookRecipes: data.cookbook(),
    startEmptyHousehold() {
      api.meals = [];
      api.menus = [];
      api.cookbookCopies.clear();
      api.settings = { default_people_count: 2 };
    },
    ingredients: data.ingredients(),
    menus: [data.menu()],
    settings: data.settings(),
    me: data.me(),
    household: data.household(),
    signedIn: true,
    shoppingLists: {} as Record<string, ShoppingList>,
    mealWarnings: [] as RecipeWarning[],
    requests: [] as LoggedRequest[],
    unavailable: false,
    issuedTickets: new Map<string, Page>(),
    overrides,
    holds,
    override(method: string, path: string | RegExp, reply: Override["reply"], times = Infinity) {
      const override = { method, path, reply, times };
      overrides.push(override);
      return {
        stop: () => {
          const index = overrides.indexOf(override);
          if (index >= 0) overrides.splice(index, 1);
        },
      };
    },
    hold(method: string, path: string | RegExp) {
      let release!: () => void;
      let reached!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      const reachedPromise = new Promise<void>((resolve) => (reached = resolve));
      const hold = { method, path, released, reached };
      holds.push(hold);
      return {
        reached: reachedPromise,
        release: () => {
          holds.splice(holds.indexOf(hold), 1);
          release();
        },
      };
    },
    calls(method: string, path: string | RegExp) {
      return api.requests.filter((request) =>
        matches({ method, path }, request.method, request.path),
      );
    },
  };
  return api;
}

type State = ReturnType<typeof createApi>;

/** Additions the household holds; listed ingredients answer as unknown to writes. */
const addition = (api: State, id: string) =>
  api.ingredients.find((entry) => entry.id === id && !entry.listed);

/** The ingredient with the units and meals of the household's recipes. */
function withUses(api: State, ingredient: Ingredient): Ingredient {
  const uses = (meal: Meal) =>
    meal.ingredients.filter((row) => row.ingredient_id === ingredient.id);
  const meals = api.meals.filter((meal) => uses(meal).length);
  const used = new Set(meals.flatMap(uses).map((row) => row.unit));
  return {
    ...ingredient,
    recipe_units: data.units.map((unit) => unit.code).filter((code) => used.has(code)),
    meals: meals
      .map(({ id, name }) => ({ id, name }))
      .sort((left, right) => compareNames(left.name, right.name)),
  };
}

const mealIdsUsing = (api: State, ingredientId: string, unit?: UnitCode) =>
  api.meals
    .filter((meal) =>
      meal.ingredients.some(
        (row) => row.ingredient_id === ingredientId && (!unit || row.unit === unit),
      ),
    )
    .map((meal) => meal.id)
    .sort();

function liveMeal(api: State, meal: Meal): Meal {
  const current = api.meals.find((entry) => entry.id === meal.id) ?? meal;
  return {
    ...current,
    ingredients: current.ingredients.map((row) => {
      const ingredient = api.ingredients.find((entry) => entry.id === row.ingredient_id);
      if (!ingredient) return row;
      return {
        ...row,
        name_es: ingredient.name_es,
        name_en: ingredient.name_en,
        package_name: row.unit === "package" ? ingredient.buying.package_name : null,
      };
    }),
  };
}

function liveMenu(api: State, menu: Menu): Menu {
  return {
    ...menu,
    days: menu.days.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => ({ ...slot, meal: liveMeal(api, slot.meal) })),
    })),
  };
}

const unit = (code: string) => data.units.find((entry) => entry.code === code)!;
/** Sums are floating point, so a whole amount may sit a hair above itself. */
const roundUp = (value: number) => Math.ceil(value - 1e-9);

/** One line's amount from the recipe amounts by unit, in what the household buys. */
function amountToBuy(ingredient: Ingredient, amounts: Map<UnitCode, number>) {
  const { buying } = ingredient;
  const weights = {
    mass: 1,
    volume: Number(buying.grams_per_cup ?? ingredient.grams_per_cup ?? 240) / unit("cup").factor!,
    count: Number(buying.grams_per_piece ?? ingredient.grams_per_piece ?? 100),
  };
  const contents = () => Number(buying.package_size) * unit(buying.package_size_unit!).factor!;

  /** The sum in the base unit of `dimension`, and whether a weight took part. */
  function total(dimension: "mass" | "volume" | "count") {
    let sum = 0;
    let approximate = false;
    for (const [code, amount] of amounts) {
      const packaged = code === "package";
      const source = unit(packaged ? buying.package_size_unit! : code)
        .dimension as keyof typeof weights;
      const base = amount * (packaged ? contents() : unit(code).factor!);
      if (source === dimension) sum += base;
      else {
        sum += (base * weights[source]) / weights[dimension];
        approximate = true;
      }
    }
    return { sum, approximate };
  }

  const line = (quantity: number, code: UnitCode, approximate: boolean) => ({
    quantity: decimal(Math.max(quantity, 0.001)),
    unit: code,
    package_name: code === "package" ? buying.package_name : null,
    approximate,
  });

  if (buying.buy_by === "piece") {
    const { sum, approximate } = total("count");
    return line(roundUp(sum), "piece", approximate);
  }
  if (buying.buy_by === "weight") {
    const { sum, approximate } = total("mass");
    const grams = roundUp(sum / 50) * 50;
    return grams < 1000 ? line(grams, "g", approximate) : line(grams / 1000, "kg", approximate);
  }
  if (buying.buy_by === "package") {
    const dimension = unit(buying.package_size_unit!).dimension as keyof typeof weights;
    const { sum, approximate } = total(dimension);
    return line(roundUp(sum / contents()), "package", approximate);
  }
  const [first, ...others] = [...amounts];
  if (!others.length) return line(first[1], first[0], false);
  const mass = [...amounts.keys()].some((code) => unit(code).dimension === "mass");
  const { sum, approximate } = total(mass ? "mass" : "volume");
  return line(sum, mass ? "g" : "ml", approximate);
}

/** Items in list order, with their ingredient's current names and category. */
function listed<T extends ShoppingLine>(api: State, items: T[]): T[] {
  const position = (code: ShoppingCategoryCode) =>
    data.shoppingCategories.find((category) => category.code === code)!.position;
  return items
    .map((item) => {
      const ingredient = api.ingredients.find((entry) => entry.id === item.ingredient_id);
      if (!ingredient) return item;
      const { name_es, name_en, shopping_category } = ingredient;
      return { ...item, name_es, name_en, shopping_category };
    })
    .sort(
      (left, right) =>
        position(left.shopping_category) - position(right.shopping_category) ||
        compareNames(left.name_en, right.name_en) ||
        left.ingredient_id.localeCompare(right.ingredient_id),
    );
}

function preview(api: State, menu: Menu): ShoppingListPreview {
  const live = liveMenu(api, menu);
  const entries = new Map<
    string,
    { ingredient: Ingredient; amounts: Map<UnitCode, number>; meals: Set<string> }
  >();
  const empty = new Map<string, { id: string; name: string }>();
  for (const { meal } of live.days.flatMap((day) => day.slots)) {
    if (!meal.ingredients.length) empty.set(meal.id, { id: meal.id, name: meal.name });
    for (const row of meal.ingredients) {
      const ingredient = api.ingredients.find((entry) => entry.id === row.ingredient_id);
      if (!ingredient || ingredient.buying.omit_from_shopping_list) continue;
      const entry = entries.get(ingredient.id) ?? {
        ingredient,
        amounts: new Map<UnitCode, number>(),
        meals: new Set<string>(),
      };
      entries.set(ingredient.id, entry);
      const amount = (quantityValue(row.quantity) * menu.people_count) / meal.servings;
      entry.amounts.set(row.unit, (entry.amounts.get(row.unit) ?? 0) + amount);
      entry.meals.add(meal.id);
    }
  }
  const items = [...entries.values()].map(({ ingredient, amounts, meals }) => ({
    ingredient_id: ingredient.id,
    name_es: ingredient.name_es,
    name_en: ingredient.name_en,
    shopping_category: ingredient.shopping_category,
    ...amountToBuy(ingredient, amounts),
    brand: ingredient.buying.brand,
    meal_ids: [...meals],
  }));
  return {
    menu_id: menu.id,
    week_start: menu.week_start,
    week_end: menu.week_end,
    people_count: menu.people_count,
    categories: structuredClone(data.shoppingCategories),
    items: listed(api, items),
    meals_without_ingredients: [...empty.values()].sort((left, right) =>
      compareNames(left.name, right.name),
    ),
  };
}

const unchecked = (line: ShoppingLine): ShoppingListItem => ({
  ...line,
  id: newId(),
  in_menu: true,
  checked_at: null,
  checked_quantity: null,
  checked_unit: null,
});

function startList(api: State, menu: Menu): ShoppingList {
  const fresh = preview(api, menu);
  const { items, ...rest } = fresh;
  const list = { ...rest, id: newId(), version: 1, stale: false, items: items.map(unchecked) };
  sources.set(list, stored(fresh));
  return list;
}

/** Whether the amount to buy now exceeds the amount bought. */
function grew(item: ShoppingListItem, line: ShoppingLine) {
  if (item.checked_quantity === null) return false;
  const needed = unit(line.unit);
  const bought = unit(item.checked_unit!);
  if (needed.dimension !== bought.dimension) return true;
  return (
    Number(line.quantity) * (needed.factor ?? 1) >
    Number(item.checked_quantity) * (bought.factor ?? 1)
  );
}

function refreshList(api: State, menu: Menu, list: ShoppingList): ShoppingList {
  const fresh = preview(api, menu);
  const items = fresh.items.map((line) => {
    const saved = list.items.find((item) => item.ingredient_id === line.ingredient_id);
    if (!saved) return unchecked(line);
    const reopen = saved.checked_at !== null && grew(saved, line);
    return { ...saved, ...line, in_menu: true, checked_at: reopen ? null : saved.checked_at };
  });
  const gone = list.items
    .filter(
      (item) =>
        item.checked_at && !fresh.items.some((line) => line.ingredient_id === item.ingredient_id),
    )
    .map((item) => ({ ...item, in_menu: false }));
  const refreshed = {
    ...list,
    people_count: fresh.people_count,
    meals_without_ingredients: fresh.meals_without_ingredients,
    items: listed(api, [...items, ...gone]),
    version: list.version + 1,
    stale: false,
  };
  sources.set(refreshed, stored(fresh));
  return refreshed;
}

/** What a saved list stores of its menu; names and categories are not stored. */
function stored(list: ShoppingList | ShoppingListPreview) {
  const lines = list.items
    .filter((item) => !("in_menu" in item) || item.in_menu)
    .map((item) => [
      item.ingredient_id,
      item.quantity,
      item.unit,
      item.package_name,
      item.brand,
      item.approximate,
      [...item.meal_ids].sort(),
    ])
    .sort(([left], [right]) => String(left).localeCompare(String(right)));
  const empty = list.meals_without_ingredients.map((meal) => meal.id);
  return JSON.stringify([list.people_count, lines, empty]);
}

/** What a list was calculated from when it started or was last refreshed. */
const sources = new WeakMap<ShoppingList, string>();

/** Whether the menu would now calculate the list differently. */
const isStale = (api: State, menu: Menu, list: ShoppingList) =>
  (sources.get(list) ?? stored(list)) !== stored(preview(api, menu));

const liveList = (api: State, list: ShoppingList): ShoppingList => ({
  ...list,
  items: listed(api, list.items),
});

/** A renamed, moved, or deleted ingredient raises the version of every list that holds it. */
function ingredientChanged(api: State, cable: Cable, ingredientId: string) {
  for (const [menuId, list] of Object.entries(api.shoppingLists)) {
    if (!list.items.some((item) => item.ingredient_id === ingredientId)) continue;
    list.version += 1;
    cable.send({ type: "list_changed", menu_id: menuId, version: list.version });
  }
}

/** A deterministic menu: each day takes, for each meal type, the next meal that fits. */
function planDays(api: State, weekStart: string, offset: number): Menu["days"] | Reply {
  const active = api.meals.filter((meal) => !meal.archived_at);
  return weekdays.map((weekday, index) => {
    const used = new Set<string>();
    const slots = data.mealTypes.map(({ code }) => {
      const eligible = active.filter((meal) => meal.meal_types.includes(code));
      const meal = eligible
        .map((_, step) => eligible[(index + offset + step) % eligible.length])
        .find((candidate) => !used.has(candidate.id));
      if (!meal) throw Object.assign(new Error(), { code });
      used.add(meal.id);
      return {
        id: newId(),
        meal_type: code,
        outside_preferred_days: false,
        meal_type_mismatch: false,
        meal,
      };
    });
    return { weekday, date: dateKey(addDays(parseISO(weekStart), index)), slots };
  });
}

function plan(api: State, weekStart: string, offset: number): Menu["days"] | Reply {
  try {
    return planDays(api, weekStart, offset) as Menu["days"];
  } catch (failure) {
    const code = (failure as { code?: MealTypeCode }).code;
    if (!code) throw failure;
    return error(422, "insufficient_meals", {
      meal_types: [code],
      available: api.meals.filter((meal) => !meal.archived_at && meal.meal_types.includes(code))
        .length,
    });
  }
}

function home(api: State, date: string): Home {
  const start = startOfISOWeek(parseISO(date));
  const week = (from: Date) => ({ week_start: dateKey(from), week_end: dateKey(addDays(from, 6)) });
  const current = week(start);
  const next = week(addDays(start, 7));
  const currentMenu = api.menus.find((menu) => menu.week_start === current.week_start);
  return {
    current_week: current,
    current_menu: currentMenu ? liveMenu(api, currentMenu) : null,
    next_week: next,
    next_week_menu_id: api.menus.find((menu) => menu.week_start === next.week_start)?.id ?? null,
    has_menus: api.menus.length > 0,
    has_meals: api.meals.some((meal) => !meal.archived_at),
  };
}

function slotOptions(api: State, menu: Menu, slotId: string): SlotOptions | undefined {
  const live = liveMenu(api, menu);
  const day = live.days.find((entry) => entry.slots.some((slot) => slot.id === slotId));
  const slot = day?.slots.find((entry) => entry.id === slotId);
  if (!day || !slot) return;
  const scheduled = new Set(live.days.flatMap((entry) => entry.slots.map((s) => s.meal.id)));
  return {
    slot_id: slotId,
    replacements: api.meals
      .filter(
        (meal) =>
          !meal.archived_at && meal.meal_types.includes(slot.meal_type) && !scheduled.has(meal.id),
      )
      .map(({ id, name }) => ({ id, name, outside_preferred_days: false })),
    swaps: live.days
      .filter((other) => other.date !== day.date)
      .flatMap((other) =>
        other.slots
          .filter(
            (candidate) =>
              candidate.meal_type === slot.meal_type &&
              candidate.meal.id !== slot.meal.id &&
              !day.slots.some((entry) => entry.meal.id === candidate.meal.id) &&
              !other.slots.some((entry) => entry.meal.id === slot.meal.id),
          )
          .map((candidate) => ({
            slot_id: candidate.id,
            weekday: other.weekday,
            date: other.date,
            meal_type: candidate.meal_type,
            meal: { id: candidate.meal.id, name: candidate.meal.name },
            outside_preferred_days: false,
            current_meal_outside_preferred_days: false,
          })),
      ),
  };
}

type MealRowPayload = {
  ingredient_id?: string | null;
  name?: unknown;
  quantity?: unknown;
  unit?: unknown;
  note?: unknown;
  shopping_category?: ShoppingCategoryCode | null;
};
type MealBody = {
  name?: unknown;
  instructions?: string | null;
  servings?: unknown;
  recipe_url?: unknown;
  meal_types?: unknown;
  preferred_days?: unknown;
  ingredients?: unknown;
};

const blankBuying = (): IngredientBuying => ({
  buy_by: null,
  package_name: null,
  package_size: null,
  package_size_unit: null,
  brand: null,
  grams_per_cup: null,
  grams_per_piece: null,
  omit_from_shopping_list: false,
});

const newAddition = (name: string, shopping_category: ShoppingCategoryCode): Ingredient => ({
  id: newId(),
  listed: false,
  name_es: name,
  name_en: name,
  synonyms_es: [],
  synonyms_en: [],
  shopping_category,
  grams_per_cup: null,
  grams_per_piece: null,
  buying: blankBuying(),
  recipe_units: [],
  meals: [],
});

/** A row's name selects a listed Spanish name, a listed English one, then an addition. */
function ingredientByName(ingredients: Ingredient[], name: string) {
  const wanted = normalize(name);
  return (
    ingredients.find((entry) => entry.listed && normalize(entry.name_es) === wanted) ??
    ingredients.find((entry) => entry.listed && normalize(entry.name_en) === wanted) ??
    ingredients.find((entry) => !entry.listed && normalize(entry.name_es) === wanted)
  );
}

const collapse = (name: unknown) =>
  typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
const validCategory = (code: unknown) =>
  data.shoppingCategories.some((category) => category.code === code);

function nameError(name: string) {
  if (!name) return { code: "blank" };
  if (name.length > 120) return { code: "too_long", count: 120 };
}

/** The meal's own field errors, and its values as the API stores them. */
function mealFields(api: State, existing: Meal | undefined, body: MealBody) {
  const fields: Fields = {};
  const name = collapse(body.name);
  const invalidName = nameError(name);
  if (invalidName) fields.name = [invalidName];
  else if (!existing?.archived_at) {
    const taken = api.meals.find(
      (meal) => meal !== existing && !meal.archived_at && normalize(meal.name) === normalize(name),
    );
    if (taken) fields.name = [{ code: "taken", meal_id: taken.id }];
  }

  const { servings } = body;
  const count =
    typeof servings === "string" && servings.trim() ? Number(servings) : (servings as number);
  if (typeof count !== "number" || Number.isNaN(count)) {
    fields.servings = [{ code: "not_a_number" }];
  } else if (!Number.isInteger(count)) {
    const code = typeof servings === "string" ? "not_an_integer" : "not_a_number";
    fields.servings = [{ code }];
  } else if (!validCount(count)) {
    fields.servings = [{ code: "in", count: { min: 1, max: 100 } }];
  }

  const recipeUrl = typeof body.recipe_url === "string" ? body.recipe_url.trim() : "";
  if (recipeUrl.length > 2048) fields.recipe_url = [{ code: "too_long", count: 2048 }];
  else if (recipeUrl && !/^https?:\/\/[^/\s]+/i.test(recipeUrl)) {
    fields.recipe_url = [{ code: "invalid" }];
  }

  const types = Array.isArray(body.meal_types) ? (body.meal_types as MealTypeCode[]) : [];
  if (!types.length) fields.meal_types = [{ code: "blank" }];
  else if (!types.every((type) => data.mealTypes.some(({ code }) => code === type))) {
    fields.meal_types = [{ code: "inclusion" }];
  }

  const days = body.preferred_days === undefined ? [] : body.preferred_days;
  if (!Array.isArray(days) || !days.every((day) => weekdays.includes(day as WeekdayName))) {
    fields.preferred_days = [{ code: "invalid" }];
  }

  return {
    fields,
    meal: {
      name,
      instructions: body.instructions || null,
      servings: count,
      recipe_url: recipeUrl || null,
      meal_types: types,
      preferred_days: days as WeekdayName[],
    },
  };
}

/** The recipe rows, the additions they create, and every row's field errors. */
function recipeRows(api: State, sent: unknown) {
  const fields: Fields = {};
  const added: Ingredient[] = [];
  const rows: MealIngredient[] = [];
  const payload = sent === undefined ? [] : sent;
  if (!Array.isArray(payload) || !payload.every((row) => row && typeof row === "object")) {
    fields.ingredients = [{ code: "invalid" }];
    return { fields, added, rows };
  }

  for (const [position, row] of (payload as MealRowPayload[]).entries()) {
    const key = `ingredients[${position}]`;
    const code = typeof row.unit === "string" ? row.unit.trim().toLowerCase() : "";
    const unitCode = data.units.find((entry) => entry.code === code)?.code;
    if (!unitCode) fields[`${key}.unit`] = [{ code: "inclusion" }];
    const quantity = String(row.quantity ?? "").trim();
    const amount = quantityValue(quantity);
    if (!(amount > 0 && amount <= 1_000_000)) fields[`${key}.quantity`] = [{ code: "invalid" }];
    const note = row.note ?? null;
    if (note !== null && typeof note !== "string") fields[`${key}.note`] = [{ code: "invalid" }];

    const byId = row.ingredient_id !== undefined && row.ingredient_id !== null;
    const name = collapse(row.name);
    const badName = row.name !== undefined && row.name !== null && typeof row.name !== "string";
    if (byId === !!name || badName) {
      fields[key] = [{ code: "ingredient_id_or_name" }];
      continue;
    }
    let ingredient = byId
      ? api.ingredients.find((entry) => entry.id === row.ingredient_id)
      : ingredientByName([...api.ingredients, ...added], name);
    if (!ingredient && byId) {
      fields[`${key}.ingredient_id`] = [{ code: "not_found" }];
      continue;
    }
    if (!ingredient) {
      const category = row.shopping_category ?? "uncategorized";
      const invalidName = nameError(name);
      if (invalidName) fields[`${key}.name`] = [invalidName];
      if (!validCategory(category)) fields[`${key}.shopping_category`] = [{ code: "inclusion" }];
      ingredient = newAddition(name, category);
      added.push(ingredient);
    }
    if (unitCode === "package" && !ingredient.buying.package_size) {
      fields[`${key}.unit`] = [{ code: "package_size_unknown" }];
    }
    if (!unitCode) continue;
    rows.push({
      id: newId(),
      ingredient_id: ingredient.id,
      name_es: ingredient.name_es,
      name_en: ingredient.name_en,
      quantity: amount > 0 ? storedQuantity(quantity) : quantity,
      unit: unitCode,
      package_name: unitCode === "package" ? ingredient.buying.package_name : null,
      note: typeof note === "string" ? note.trim() || null : null,
      position,
    });
  }
  return { fields, added, rows };
}

function activeCookbookCopy(api: State, code: string) {
  const id = api.cookbookCopies.get(code);
  return api.meals.find((meal) => meal.id === id && !meal.archived_at);
}

function scaleCookbookRecipe(recipe: CookbookRecipe, servings: number): CookbookRecipe {
  if (servings === recipe.servings) return recipe;
  return {
    ...recipe,
    servings,
    ingredients: recipe.ingredients.map((row) => {
      const [value, divisor] = row.quantity.split("/");
      const places = value.split(".")[1]?.length ?? 0;
      const originalDenominator = divisor ? Number(divisor) : 10 ** places;
      const originalNumerator = Math.round(Number(value) * (divisor ? 1 : originalDenominator));
      const numerator = originalNumerator * servings;
      const denominator = originalDenominator * recipe.servings;
      const wholePiece = row.unit === "piece" && originalNumerator % originalDenominator === 0;
      if (wholePiece) return { ...row, quantity: String(Math.ceil(numerator / denominator)) };
      const metric = row.unit === "g" || row.unit === "ml";
      const increment = metric ? (numerator < 50 * denominator ? 5 : 10) : 0.25;
      const quantity = Math.max(
        increment,
        Math.round(numerator / (denominator * increment)) * increment,
      );
      return { ...row, quantity: String(quantity) };
    }),
  };
}

function copyCookbook(api: State, body: RequestBody): Reply {
  const { codes, locale } = body;
  const recipes = api.cookbookRecipes;
  const fields: Record<string, { code: string }[]> = {};
  if (codes === undefined || (Array.isArray(codes) && !codes.length))
    fields.codes = [{ code: "blank" }];
  else if (!Array.isArray(codes)) fields.codes = [{ code: "invalid" }];
  else
    codes.forEach((code, index) => {
      if (typeof code !== "string") fields[`codes[${index}]`] = [{ code: "invalid" }];
      else if (!recipes.some((recipe) => recipe.code === code))
        fields[`codes[${index}]`] = [{ code: "inclusion" }];
    });
  if (locale !== "es" && locale !== "en")
    fields.locale = [{ code: locale == null ? "blank" : "inclusion" }];
  if (Object.keys(fields).length) return invalid(fields);
  if (!Array.isArray(codes) || (locale !== "es" && locale !== "en"))
    throw new Error("Invalid copy");

  const result: CookbookCopies = { created: [], skipped: [] };
  for (const selected of recipes.filter(({ code }) => codes.includes(code))) {
    const recipe = scaleCookbookRecipe(selected, api.settings.default_people_count);
    const name = recipe[`name_${locale}`];
    const match =
      activeCookbookCopy(api, recipe.code) ??
      api.meals.find((meal) => !meal.archived_at && compareNames(meal.name.trim(), name) === 0);
    if (match) {
      result.skipped.push({ code: recipe.code, meal_id: match.id });
      continue;
    }

    const meal: Meal = {
      id: newId(),
      name,
      instructions: recipe[`instructions_${locale}`],
      servings: recipe.servings,
      recipe_url: null,
      meal_types: recipe.meal_types,
      preferred_days: [],
      archived_at: null,
      ingredients: recipe.ingredients.map(
        ({ ingredient_id, name_es, name_en, quantity, unit, ...notes }, position) => ({
          id: newId(),
          ingredient_id,
          name_es,
          name_en,
          quantity,
          unit,
          note: notes[`note_${locale}`],
          package_name: null,
          position,
        }),
      ),
    };
    result.created.push(meal);
    api.meals.push(meal);
    api.cookbookCopies.set(recipe.code, meal.id);
  }
  return { status: 201, body: { data: result } };
}

function saveMeal(api: State, id: string | undefined, body: MealBody): Reply {
  const existing = id ? api.meals.find((meal) => meal.id === id) : undefined;
  if (id && !existing) return error(404, "meal_not_found");
  const own = mealFields(api, existing, body);
  const recipe = recipeRows(api, body.ingredients);
  const fields = { ...own.fields, ...recipe.fields };
  // Nothing is written unless every field passes.
  if (Object.keys(fields).length) return invalid(fields);

  api.ingredients.push(...recipe.added);
  const meal: Meal = {
    ...own.meal,
    id: existing?.id ?? newId(),
    archived_at: existing?.archived_at ?? null,
    ingredients: recipe.rows,
  };
  api.meals = existing
    ? api.meals.map((entry) => (entry.id === meal.id ? meal : entry))
    : [...api.meals, meal];
  const warnings = api.mealWarnings;
  api.mealWarnings = [];
  return { status: existing ? 200 : 201, body: { data: meal, warnings } };
}

function saveAddition(api: State, cable: Cable, id: string | undefined, body: RequestBody): Reply {
  const existing = id === undefined ? undefined : addition(api, id);
  if (id !== undefined && !existing) return error(404, "ingredient_not_found");
  // A field left out keeps its value; a sent `null` is a value.
  const sent = "name" in body ? body.name : existing?.name_es;
  const name = collapse(sent);
  const category = (
    "shopping_category" in body
      ? body.shopping_category
      : (existing?.shopping_category ?? "uncategorized")
  ) as ShoppingCategoryCode;

  const fields: Fields = {};
  const invalidName = nameError(name);
  if (sent !== undefined && sent !== null && typeof sent !== "string") {
    fields.name = [{ code: "invalid" }];
  } else if (invalidName) fields.name = [invalidName];
  else if (!existing || normalize(existing.name_es) !== normalize(name)) {
    // A listed ingredient is named before another addition.
    const others = api.ingredients.filter((entry) => entry !== existing);
    const taken = ingredientByName(others, name);
    if (taken) fields.name = [{ code: "taken", ingredient_id: taken.id }];
  }
  if (!validCategory(category)) {
    fields.shopping_category = [{ code: "inclusion" }];
  }
  if (Object.keys(fields).length) return invalid(fields);

  if (!existing) {
    const ingredient = newAddition(name, category);
    api.ingredients.push(ingredient);
    return { status: 201, body: { data: withUses(api, ingredient) } };
  }
  const shown = existing.name_es !== name || existing.shopping_category !== category;
  Object.assign(existing, { name_es: name, name_en: name, shopping_category: category });
  if (shown) ingredientChanged(api, cable, existing.id);
  return { status: 200, body: { data: withUses(api, existing) } };
}

function deleteAddition(api: State, cable: Cable, id: string): Reply {
  if (!addition(api, id)) return error(404, "ingredient_not_found");
  const mealIds = mealIdsUsing(api, id);
  if (mealIds.length) return error(409, "ingredient_in_use", { meal_ids: mealIds });
  ingredientChanged(api, cable, id);
  for (const list of Object.values(api.shoppingLists)) {
    list.items = list.items.filter((item) => item.ingredient_id !== id);
  }
  api.ingredients = api.ingredients.filter((entry) => entry.id !== id);
  return { status: 204 };
}

const packageNames = ["jar", "can", "bag", "bottle", "box", "package"];
const packageSizeUnits = ["g", "kg", "ml", "l", "piece"];

/** The whole answer: a field left out takes its empty value. */
function saveBuying(api: State, id: string, body: RequestBody): Reply {
  const ingredient = api.ingredients.find((entry) => entry.id === id);
  if (!ingredient) return error(404, "ingredient_not_found");
  const fields: Fields = {};
  const reject = (field: string, code: string, count?: number) => {
    fields[field] = [{ code, ...(count === undefined ? {} : { count }) }];
    return null;
  };
  /** Package codes ignore case and surrounding spaces, and blank is missing. */
  const code = (field: "package_name" | "package_size_unit", codes: string[]) => {
    const value = body[field] ?? null;
    if (value === null || (typeof value === "string" && !value.trim())) return null;
    const text = typeof value === "string" ? value.trim().toLowerCase() : "";
    return codes.includes(text) ? text : reject(field, "inclusion");
  };
  const number = (field: "package_size" | "grams_per_cup" | "grams_per_piece") => {
    const value = body[field] ?? null;
    const blank = typeof value === "string" && !value.trim();
    // A blank package size is a missing one; a blank weight is not a number.
    if (value === null || (blank && field === "package_size")) return null;
    const numeric = typeof value === "number" || (typeof value === "string" && !blank);
    const amount = numeric ? Number(value) : NaN;
    if (!Number.isFinite(amount)) return reject(field, "not_a_number");
    if (amount <= 0) return reject(field, "greater_than", 0);
    if (amount > 1_000_000) return reject(field, "less_than_or_equal_to", 1_000_000);
    return String(Number(amount.toFixed(6)));
  };

  const sentBuyBy = body.buy_by ?? null;
  const buyBy =
    sentBuyBy === null || ["piece", "weight", "package"].includes(sentBuyBy as string)
      ? sentBuyBy
      : reject("buy_by", "inclusion");
  const packaged = body.buy_by === "package";
  const answer = {
    buy_by: buyBy,
    package_name: packaged ? code("package_name", packageNames) : null,
    package_size: packaged ? number("package_size") : null,
    package_size_unit: packaged ? code("package_size_unit", packageSizeUnits) : null,
    grams_per_cup: number("grams_per_cup"),
    grams_per_piece: number("grams_per_piece"),
    brand: null as string | null,
    omit_from_shopping_list: false,
  };
  if (packaged) {
    for (const field of ["package_name", "package_size", "package_size_unit"] as const) {
      if (answer[field] === null && !fields[field]) reject(field, "blank");
    }
  }
  if (typeof body.brand === "string") {
    if (body.brand.trim().length > 120) reject("brand", "too_long", 120);
    else answer.brand = body.brand.trim() || null;
  } else if (body.brand !== undefined && body.brand !== null) reject("brand", "invalid");
  if (typeof body.omit_from_shopping_list === "boolean") {
    answer.omit_from_shopping_list = body.omit_from_shopping_list;
  } else if (body.omit_from_shopping_list !== undefined) {
    reject("omit_from_shopping_list", "inclusion");
  }
  if (Object.keys(fields).length) return invalid(fields);

  const mealIds = answer.buy_by === "package" ? [] : mealIdsUsing(api, id, "package");
  if (mealIds.length) return error(409, "used_in_packages", { meal_ids: mealIds });
  ingredient.buying = answer as IngredientBuying;
  return { status: 200, body: { data: withUses(api, ingredient) } };
}

/** The fields any mocked request may send; each route reads its own. */
type RequestBody = {
  codes?: unknown;
  locale?: unknown;
  default_people_count?: unknown;
  email?: unknown;
  name?: unknown;
  week_start?: unknown;
  date?: unknown;
  people_count?: number;
  expected_meal_id?: string;
  meal_id?: string;
  a?: { slot_id: string; expected_meal_id: string };
  b?: { slot_id: string; expected_meal_id: string };
  checked?: unknown;
  shopping_category?: unknown;
  buy_by?: unknown;
  package_name?: unknown;
  package_size?: unknown;
  package_size_unit?: unknown;
  brand?: unknown;
  grams_per_cup?: unknown;
  grams_per_piece?: unknown;
  omit_from_shopping_list?: unknown;
};

function listEtag(list: ShoppingList) {
  return `"${list.version}${list.stale ? "-stale" : ""}"`;
}

function orderedMembers(members: HouseholdMember[]) {
  const order = (member: HouseholdMember) => {
    if (member.role === "owner") return 0;
    return member.status === "active" ? 1 : 2;
  };
  return [...members].sort(
    (left, right) =>
      order(left) - order(right) || (left.joined_at ?? "").localeCompare(right.joined_at ?? ""),
  );
}

function respondToHousehold(api: State, method: string, path: string, body: RequestBody): Reply {
  const contract = data.contracts.household;
  const { me, household } = api;
  const owner = me.household.role === "owner";
  const success = (data: unknown, status = 200): Reply => ({
    status,
    headers: { "Cache-Control": "no-store" },
    body: { data },
  });
  const currentHousehold = () => ({ ...household, members: orderedMembers(household.members) });
  const caller = owner
    ? household.members.find((member) => member.role === "owner")
    : household.members.find((member) => member.email && member.email === me.user.email);

  if (path === "/me") {
    if (method === "GET") {
      if (caller?.status === "invited") {
        caller.status = "active";
        caller.joined_at = `${data.today}T12:00:00.000Z`;
      }
      return success(me);
    }
    if (method === "DELETE") {
      api.signedIn = false;
      household.members = household.members.filter((member) => member.id !== caller?.id);
      const successor = orderedMembers(household.members).find(
        (member) => member.status === "active",
      );
      if (owner && successor) successor.role = "owner";
      if (!successor) household.members = [];
      return contract.leave.response;
    }
  }

  if (path === "/household" && method === "GET") return success(currentHousehold());
  if (!owner) return contract.ownerRequired.response;

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (path === "/household" && method === "PATCH") {
    if (!name) return fieldError("name", "blank");
    household.name = name;
    me.household.name = name;
    return success(currentHousehold());
  }

  if (path === "/household/members" && method === "POST") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fields: Record<string, { code: string; count?: number }[]> = {};
    if (!email) fields.email = [{ code: "blank" }];
    else if (email.length > 254) fields.email = [{ code: "too_long", count: 254 }];
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = [{ code: "invalid" }];
    if (!name) fields.name = [{ code: "blank" }];
    else if (name.length > 300) fields.name = [{ code: "too_long", count: 300 }];
    if (Object.keys(fields).length) {
      return { status: 422, body: { error: { code: "validation_failed", fields } } };
    }
    if (household.members.some((member) => member.email === email))
      return contract.emailTaken.response;

    const invitation = data.invitation();
    invitation.member = { ...invitation.member, id: newId(), email, name };
    household.members.push(invitation.member);
    return success(invitation, 201);
  }

  const match = path.match(/^\/household\/members\/([^/]+)(\/set_password_link)?$/);
  if (match) {
    const member = household.members.find(({ id }) => id === match[1]);
    if (!member) return contract.memberNotFound.response;
    if (match[2] && method === "POST") {
      return member.status === "active"
        ? contract.memberJoined.response
        : success(data.passwordLink());
    }
    if (!match[2] && method === "DELETE") {
      if (member.id === caller?.id) return contract.cannotRemoveSelf.response;
      household.members = household.members.filter(({ id }) => id !== member.id);
      return contract.remove.response;
    }
  }
  throw new Error(`Unexpected household request: ${method} ${path}`);
}

const redirect = (path: string): Reply => ({
  status: 302,
  headers: { Location: `${ORIGIN}${path}` },
});

function respond(
  api: State,
  cable: Cable,
  request: Request,
  method: string,
  url: URL,
  body: RequestBody,
  ifNoneMatch: string | undefined,
): Reply {
  const path = url.pathname;
  const ok = (value: unknown, status = 200): Reply => ({ status, body: { data: value } });
  let match: RegExpMatchArray | null;

  const { authentication } = data.contracts;
  if (method === "GET" && path === "/auth/sign_in") {
    api.signedIn = true;
    return redirect(url.searchParams.get("return_to") ?? "/");
  }
  if (method === "DELETE" && path === "/auth/session") {
    api.signedIn = false;
    return authentication.signOut.response;
  }
  if (method === "GET" && path === LOGOUT.pathname) return redirect("/");
  if (!api.signedIn) return authentication.unauthenticated.response;
  if (method === "POST" && path === "/realtime/tickets") {
    const response = structuredClone(data.contracts.realtime.issueTicket.response);
    const ticket = newId();
    api.issuedTickets.set(ticket, request.frame().page());
    response.body.data = { ticket, expires_at: new Date(Date.now() + 30_000).toISOString() };
    return response;
  }
  if (path === "/me" || path === "/household" || path.startsWith("/household/")) {
    return respondToHousehold(api, method, path, body);
  }
  if (method === "GET" && path === "/units") return ok(data.units);
  if (method === "GET" && path === "/meal_types") return ok(data.mealTypes);
  if (method === "GET" && path === "/shopping_categories") return ok(data.shoppingCategories);

  if (path === "/settings") {
    if (method === "GET") return ok(api.settings);
    if (!validCount(body.default_people_count)) {
      return fieldError("default_people_count", "in", { min: 1, max: 100 });
    }
    api.settings = { default_people_count: body.default_people_count };
    return ok(api.settings);
  }

  if (method === "GET" && path === "/home") {
    const date = url.searchParams.get("date") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fieldError("date", "invalid");
    return ok(home(api, date));
  }

  if (method === "GET" && path === "/cookbook") {
    return ok(
      api.cookbookRecipes.map((recipe) => ({
        ...scaleCookbookRecipe(recipe, api.settings.default_people_count),
        meal_id: activeCookbookCopy(api, recipe.code)?.id ?? null,
      })),
    );
  }
  if (method === "POST" && path === "/cookbook/copies") return copyCookbook(api, body);

  if (path === "/meals") {
    if (method === "POST") return saveMeal(api, undefined, body as MealBody);
    const archived = url.searchParams.get("archived") === "true";
    return ok(
      api.meals
        .filter((meal) => !!meal.archived_at === archived)
        .map((meal) => liveMeal(api, meal))
        .sort((left, right) => compareNames(left.name, right.name)),
    );
  }
  if ((match = path.match(/^\/meals\/([^/]+)$/))) {
    if (method === "PUT") return saveMeal(api, match[1], body as MealBody);
    const meal = api.meals.find((entry) => entry.id === match![1]);
    if (!meal) return error(404, "meal_not_found");
    if (method === "DELETE") {
      meal.archived_at ??= `${data.today}T12:00:00.000Z`;
      return { status: 204 };
    }
    return ok(liveMeal(api, meal));
  }

  if (path === "/ingredients") {
    if (method === "POST") return saveAddition(api, cable, undefined, body);
    return ok(
      api.ingredients
        .map((ingredient) => withUses(api, ingredient))
        .sort(
          (left, right) =>
            compareNames(left.name_en, right.name_en) || left.id.localeCompare(right.id),
        ),
    );
  }
  if ((match = path.match(/^\/ingredients\/([^/]+)\/buying$/)) && method === "PUT") {
    return saveBuying(api, match[1], body);
  }
  if ((match = path.match(/^\/ingredients\/([^/]+)$/))) {
    if (method === "PATCH") return saveAddition(api, cable, match[1], body);
    if (method === "DELETE") return deleteAddition(api, cable, match[1]);
  }

  if (path === "/menus") {
    if (method === "GET") {
      const summaries: MenuSummary[] = [...api.menus]
        .sort((left, right) => right.week_start.localeCompare(left.week_start))
        .map(({ id, week_start, week_end, people_count }) => ({
          id,
          week_start,
          week_end,
          people_count,
        }));
      return ok(summaries);
    }
    const weekStart = String(body.week_start ?? "");
    if (api.menus.some((menu) => menu.week_start === weekStart)) return error(409, "menu_exists");
    const days = plan(api, weekStart, 0);
    if (!Array.isArray(days)) return days;
    const menu: Menu = {
      id: newId(),
      week_start: weekStart,
      week_end: dateKey(addDays(parseISO(weekStart), 6)),
      people_count: api.settings.default_people_count,
      created_at: "2026-12-09T12:00:00.000Z",
      days,
    };
    api.menus.push(menu);
    return ok(liveMenu(api, menu), 201);
  }

  if ((match = path.match(/^\/menus\/([^/]+)(\/.*)?$/))) {
    const menu = api.menus.find((entry) => entry.id === match![1]);
    if (!menu) return error(404, "menu_not_found");
    const rest = match[2] ?? "";
    const list = api.shoppingLists[menu.id];
    if (list) list.stale = isStale(api, menu, list);

    if (rest === "") {
      if (method === "GET") return ok(liveMenu(api, menu));
      if (!validCount(body.people_count)) {
        return fieldError("people_count", "in", { min: 1, max: 100 });
      }
      menu.people_count = body.people_count;
      return ok(liveMenu(api, menu));
    }
    if (rest === "/regenerate") {
      if (menu.week_end < String(body.date)) return error(409, "menu_in_past");
      const days = plan(api, menu.week_start, 1);
      if (!Array.isArray(days)) return days;
      menu.days = days;
      cable.send({ type: "menu_changed", menu_id: menu.id });
      return ok(liveMenu(api, menu));
    }
    if ((match = rest.match(/^\/slots\/([^/]+)\/options$/))) {
      const options = slotOptions(api, menu, match[1]);
      return options ? ok(options) : error(404, "slot_not_found");
    }
    if ((match = rest.match(/^\/slots\/([^/]+)$/))) {
      const slot = menu.days.flatMap((day) => day.slots).find((entry) => entry.id === match![1]);
      if (!slot) return error(404, "slot_not_found");
      if (slot.meal.id !== body.expected_meal_id) {
        return error(409, "stale_slot", { slot_id: slot.id, meal_id: slot.meal.id });
      }
      const meal = api.meals.find((entry) => entry.id === body.meal_id);
      if (!meal) return fieldError("meal_id", "not_found");
      if (meal.archived_at) return fieldError("meal_id", "archived");
      if (!meal.meal_types.includes(slot.meal_type)) return error(422, "incompatible_meal_type");
      if (menu.days.some((day) => day.slots.some((entry) => entry.meal.id === meal.id))) {
        return error(409, "meal_already_scheduled");
      }
      slot.meal = meal;
      cable.send({ type: "menu_changed", menu_id: menu.id });
      return ok(liveMenu(api, menu));
    }
    if (rest === "/swaps") {
      const slots = menu.days.flatMap((day) => day.slots);
      const a = slots.find((entry) => entry.id === body.a?.slot_id);
      const b = slots.find((entry) => entry.id === body.b?.slot_id);
      if (!a || !b) return error(404, "slot_not_found");
      if (a.meal.id !== body.a!.expected_meal_id || b.meal.id !== body.b!.expected_meal_id) {
        return error(409, "stale_slot");
      }
      [a.meal, b.meal] = [b.meal, a.meal];
      cable.send({ type: "menu_changed", menu_id: menu.id });
      return ok(liveMenu(api, menu));
    }
    if (rest === "/shopping_preview") return ok(preview(api, menu));
    if (rest === "/shopping_list") {
      const headers = { "Cache-Control": "no-store", ...(list && { ETag: listEtag(list) }) };
      if (method === "GET") {
        const tag = (ifNoneMatch ?? "").replace(/^W\//, "");
        if (list && tag === listEtag(list)) return { status: 304, headers };
        return { status: 200, body: { data: list ? liveList(api, list) : null }, headers };
      }
      if (list) return { status: 200, body: { data: liveList(api, list) }, headers };
      const started = startList(api, menu);
      api.shoppingLists[menu.id] = started;
      cable.send({ type: "list_changed", menu_id: menu.id, version: 1 });
      return { status: 201, body: { data: started }, headers: { ETag: listEtag(started) } };
    }
    if (rest === "/shopping_list/refresh") {
      if (!list) return error(404, "shopping_list_not_found");
      if (!list.stale)
        return {
          status: 200,
          body: { data: liveList(api, list) },
          headers: { ETag: listEtag(list) },
        };
      const refreshed = refreshList(api, menu, list);
      api.shoppingLists[menu.id] = refreshed;
      cable.send({ type: "list_changed", menu_id: menu.id, version: refreshed.version });
      return { status: 200, body: { data: refreshed }, headers: { ETag: listEtag(refreshed) } };
    }
    if ((match = rest.match(/^\/shopping_list\/items\/([^/]+)$/))) {
      if (typeof body.checked !== "boolean") return fieldError("checked", "inclusion");
      if (!list) return error(404, "shopping_list_not_found");
      const item = list.items.find((entry) => entry.id === match![1]);
      if (!item) return error(404, "shopping_list_item_not_found");
      if (body.checked !== !!item.checked_at) {
        Object.assign(
          item,
          body.checked
            ? {
                checked_at: "2026-12-09T12:00:00.000Z",
                checked_quantity: item.quantity,
                checked_unit: item.unit,
              }
            : { checked_at: null, checked_quantity: null, checked_unit: null },
        );
        list.version += 1;
        cable.send({
          type: "item_changed",
          menu_id: menu.id,
          version: list.version,
          item: listed(api, [item])[0],
        });
      }
      return ok({ item: listed(api, [item])[0], version: list.version });
    }
  }
  throw new Error(`Unexpected API request: ${method} ${path}`);
}

async function mockCable(context: BrowserContext, api: State): Promise<Cable> {
  const connections = new Map<WebSocketRoute, { page: Page; identifiers: string[] }>();
  const tickets: (string | null)[] = [];
  await context.exposeBinding("mockCablePing", ({ page }, time: number) => {
    for (const [socket, connection] of connections) {
      if (connection.page === page) socket.send(JSON.stringify({ type: "ping", message: time }));
    }
  });
  await context.addInitScript(() => {
    window.addEventListener("DOMContentLoaded", () => {
      const { mockCablePing } = window as typeof window & {
        mockCablePing: (time: number) => Promise<void>;
      };
      window.setInterval(() => void mockCablePing(Math.floor(Date.now() / 1000)), 3000);
    });
  });

  async function disconnect(socket: WebSocketRoute, reason?: "remote" | "unauthorized") {
    if (reason) socket.send(JSON.stringify({ type: "disconnect", reason, reconnect: false }));
    connections.delete(socket);
    await socket.close();
  }

  await context.routeWebSocket(/^ws:\/\/127\.0\.0\.1:4173\/cable(?:\?|$)/, async (socket) => {
    const ticket = new URL(socket.url()).searchParams.get("ticket");
    tickets.push(ticket);
    const page = ticket ? api.issuedTickets.get(ticket) : undefined;
    if (!ticket || !page) {
      await disconnect(socket, "unauthorized");
      return;
    }
    api.issuedTickets.delete(ticket);
    const identifiers: string[] = [];
    connections.set(socket, { page, identifiers });
    socket.onClose(() => connections.delete(socket));
    socket.onMessage((message) => {
      const command = JSON.parse(message.toString()) as { command: string; identifier: string };
      if (command.command !== "subscribe") return;
      const { menu_id } = JSON.parse(command.identifier) as { menu_id?: string };
      const accepted = api.signedIn && api.menus.some(({ id }) => id === menu_id);
      if (accepted) identifiers.push(command.identifier);
      socket.send(
        JSON.stringify({
          type: accepted ? "confirm_subscription" : "reject_subscription",
          identifier: command.identifier,
        }),
      );
    });
    socket.send(JSON.stringify({ type: "welcome" }));
  });
  const subscriptions = () =>
    [...connections].flatMap(([socket, { identifiers }]) =>
      identifiers.map((identifier) => ({
        socket,
        identifier,
        menu_id: (JSON.parse(identifier) as { menu_id: string }).menu_id,
      })),
    );
  return {
    send(event) {
      for (const subscription of subscriptions()) {
        if (subscription.menu_id !== event.menu_id) continue;
        subscription.socket.send(
          JSON.stringify({ identifier: subscription.identifier, message: event }),
        );
      }
    },
    subscriptions: () => subscriptions().map(({ menu_id }) => ({ menu_id })),
    tickets: () => [...tickets],
    async disconnect(reason) {
      await Promise.all([...connections.keys()].map((socket) => disconnect(socket, reason)));
    },
  };
}

export const test = base.extend<{ api: MockApi; runtimeErrors: void }>({
  api: [
    async ({ context, page }, use) => {
      const api = createApi();
      // Dates and the default week come from this fixed local time.
      await page.clock.setFixedTime(new Date(`${data.today}T12:00:00`));
      const cable = await mockCable(context, api);
      const answer = async (route: Route) => {
        const request = route.request();
        const url = new URL(request.url());
        url.pathname = url.pathname.replace(/^\/api\//, "/");
        const method = request.method();
        const headers = await request.allHeaders();
        const body = request.postData() ? request.postDataJSON() : {};
        api.requests.push({ method, path: url.pathname, query: url.searchParams, headers, body });
        if (api.unavailable) return route.abort();
        const hold = api.holds.find((entry) => matches(entry, method, url.pathname));
        if (hold) {
          hold.reached();
          await hold.released;
        }
        const override = api.overrides.find((entry) => matches(entry, method, url.pathname));
        let reply: Reply;
        if (override) {
          override.times -= 1;
          if (override.times <= 0) api.overrides.splice(api.overrides.indexOf(override), 1);
          reply = typeof override.reply === "function" ? override.reply(request) : override.reply;
        } else {
          reply = respond(api, cable, request, method, url, body, headers["if-none-match"]);
        }
        if (reply === "abort") return route.abort();
        return route.fulfill({
          status: reply.status,
          headers: reply.headers,
          ...(reply.body === undefined ? {} : { json: reply.body }),
        });
      };
      // Patterns are matched in the browser; a matcher function would send every module
      // Vite serves through the test process. The API's starts at the path, because
      // Vite serves source modules under /src/api/.
      await context.route(`${ORIGIN}/api/**`, answer);
      await context.route(`${LOGOUT.origin}${LOGOUT.pathname}**`, answer);
      await use(Object.assign(api, { cable }));
    },
    { auto: true },
  ],
  runtimeErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await use();
      expect(errors, "Uncaught browser errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function openConnectedShoppingList(page: Page, api: MockApi) {
  const hold = api.hold("POST", data.contracts.realtime.issueTicket.request.path);
  const listPath = `/menus/${data.menuId}/shopping_list`;
  await page.goto(`/menus/${data.menuId}/shopping-list`);
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  const confirmationRead = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api${listPath}` &&
      response.request().method() === "GET" &&
      response.request().headers()["if-none-match"] === '"1"',
  );
  hold.release();
  expect((await confirmationRead).status()).toBe(304);
}

export async function advanceShoppingListPoll(page: Page) {
  // Advance in steps so the test server can deliver each heartbeat.
  for (let elapsed = 0; elapsed < 60_000; elapsed += 3000) {
    await page.clock.runFor(3000);
  }
}

export async function navigateTo(
  page: Page,
  name: "My menu" | "My meals" | "My Ingredients" | "Saved Menus" | "Household",
) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const destination = {
    "My menu": "/",
    "My meals": "/meals",
    "My Ingredients": "/ingredients",
    "Saved Menus": "/saved-menus",
    Household: "/settings",
  }[name];
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("link", { name: new RegExp(name, "i") })
    .click();
  await expect(page).toHaveURL(destination);
}

export function editorScreen(page: Page) {
  return page.getByRole("region", {
    name: /^(A new favorite|Edit meal|Add ingredient|Edit ingredient|Un nuevo favorito|Editar comida|Agregar ingrediente|Editar ingrediente)$/,
  });
}

export async function openEditorFromIndex(
  page: Page,
  name: string,
  action: "Edit meal" | "Edit ingredient" | "Editar ingrediente",
) {
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
}

export async function cancelEditor(page: Page) {
  const accept = (dialog: import("@playwright/test").Dialog) => dialog.accept();
  page.on("dialog", accept);
  try {
    await editorScreen(page)
      .getByRole("button", { name: /^(Back|Volver|Cancel|Cancelar)$/ })
      .last()
      .click();
    await expect(editorScreen(page)).toHaveCount(0);
  } finally {
    page.off("dialog", accept);
  }
}

/** Fills in the least an English new-recipe editor needs, then saves. */
export async function saveNewRecipe(page: Page, name: string) {
  const editor = editorScreen(page);
  await editor.getByLabel("Meal name", { exact: true }).fill(name);
  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await sheet.getByLabel("Servings", { exact: true }).fill("2");
  // Writing from a lunch step starts with Lunch chosen, and a click would drop it.
  const lunch = sheet.getByRole("button", { name: "Lunch", exact: true });
  if ((await lunch.getAttribute("aria-pressed")) !== "true") await lunch.click();
  await expect(lunch).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
}
