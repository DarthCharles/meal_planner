import type { BrowserContext, Page, Request, WebSocketRoute } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import { addDays, formatISO, parseISO, startOfISOWeek } from "date-fns";

import type {
  Home,
  Household,
  HouseholdMember,
  Ingredient,
  Me,
  Meal,
  MealIngredient,
  MealTypeCode,
  Menu,
  MenuSummary,
  Settings,
  ShoppingLine,
  ShoppingList,
  ShoppingListItem,
  ShoppingListPreview,
  ShoppingUnitCode,
  SlotOptions,
  WeekdayName,
} from "@api/types";

import * as data from "./data";

const API = "http://127.0.0.1:4174";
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
  ingredients: Ingredient[];
  /** Menus as saved; slots are filled with the current meals on each read. */
  menus: Menu[];
  settings: Settings;
  me: Me;
  household: Household;
  accountDeleted: boolean;
  shoppingLists: Record<string, ShoppingList>;
  /** Warnings the next meal save returns. */
  mealWarnings: unknown[];
  /** Every request, in order, except CORS preflights. */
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
  /** Holds every matching request until `release` is called. */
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
const fractions: Record<string, number> = {
  "½": 0.5,
  "⅓": 1 / 3,
  "¼": 0.25,
  "¾": 0.75,
  "⅔": 2 / 3,
};

function quantityValue(text: string) {
  const glyph = text.match(/^(\d+)?\s*([½⅓¼¾⅔])$/);
  if (glyph) return Number(glyph[1] ?? 0) + fractions[glyph[2]];
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]);
  return Number(text);
}

/** A recipe quantity as the API stores it: a decimal when exact, otherwise a fraction. */
function storedQuantity(text: string) {
  const value = quantityValue(text.trim());
  if (Number.isInteger(value * 1_000_000)) return String(value);
  const thirds = Math.round(value * 3);
  return `${thirds}/3`;
}

function fieldError(field: string, code: string, count?: unknown): Reply {
  return {
    status: 422,
    body: {
      error: {
        code: "validation_failed",
        fields: { [field]: [{ code, ...(count ? { count } : {}) }] },
      },
    },
  };
}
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
    meals: data.meals(),
    ingredients: data.ingredients(),
    menus: [data.menu()],
    settings: data.settings(),
    me: data.me(),
    household: data.household(),
    accountDeleted: false,
    shoppingLists: {} as Record<string, ShoppingList>,
    mealWarnings: [] as unknown[],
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

function withIngredientMeals(api: State, ingredient: Ingredient): Ingredient {
  const meals = api.meals
    .filter((meal) => meal.ingredients.some((row) => row.ingredient_id === ingredient.id))
    .map(({ id, name }) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
  return { ...ingredient, meals };
}

function liveMeal(api: State, meal: Meal): Meal {
  const current = api.meals.find((entry) => entry.id === meal.id) ?? meal;
  return {
    ...current,
    ingredients: current.ingredients.map((row) => {
      const ingredient = api.ingredients.find((entry) => entry.id === row.ingredient_id);
      return {
        ...row,
        name: ingredient?.name ?? row.name,
        package_name: row.unit === "package" ? (ingredient?.package_name ?? null) : null,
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

function preview(api: State, menu: Menu): ShoppingListPreview {
  const live = liveMenu(api, menu);
  const lines = new Map<string, ShoppingLine>();
  const empty = new Map<string, { id: string; name: string }>();
  for (const { meal } of live.days.flatMap((day) => day.slots)) {
    if (!meal.ingredients.length) empty.set(meal.id, { id: meal.id, name: meal.name });
    for (const row of meal.ingredients) {
      const ingredient = api.ingredients.find((entry) => entry.id === row.ingredient_id);
      if (!ingredient || ingredient.omit_from_shopping_list) continue;
      // Kitchen volumes are bought in millilitres.
      const unitInfo = data.units.find((entry) => entry.code === row.unit)!;
      const kitchen = ["teaspoon", "tablespoon", "cup"].includes(row.unit);
      const unit = (kitchen ? "ml" : row.unit) as ShoppingUnitCode;
      const amount =
        (quantityValue(row.quantity) * (kitchen ? unitInfo.factor! : 1) * menu.people_count) /
        meal.servings;
      const key = `${row.ingredient_id}:${unit}`;
      const line = lines.get(key);
      const total = (line ? Number(line.needed_quantity) : 0) + amount;
      lines.set(key, {
        ingredient_id: ingredient.id,
        name: ingredient.name,
        shopping_category: ingredient.shopping_category,
        quantity: decimal(total),
        unit,
        package_name: unit === "package" ? ingredient.package_name : null,
        needed_quantity: decimal(total),
        needed_unit: unit,
        leftovers: [],
        status: "calculated",
        missing_equivalence: null,
        meal_ids: [...new Set([...(line?.meal_ids ?? []), meal.id])],
      });
    }
  }
  return {
    menu_id: menu.id,
    week_start: menu.week_start,
    week_end: menu.week_end,
    people_count: menu.people_count,
    categories: structuredClone(data.shoppingCategories),
    items: [...lines.values()].sort((left, right) => left.name.localeCompare(right.name)),
    meals_without_ingredients: [...empty.values()],
  };
}

function startList(api: State, menu: Menu): ShoppingList {
  const { items, ...rest } = preview(api, menu);
  return {
    ...rest,
    id: newId(),
    version: 1,
    stale: false,
    items: items.map((line) => ({
      ...line,
      id: newId(),
      in_menu: true,
      checked_at: null,
      checked_quantity: null,
      checked_unit: null,
    })),
  };
}

function refreshList(api: State, menu: Menu, list: ShoppingList): ShoppingList {
  const fresh = preview(api, menu);
  const key = (line: { ingredient_id: string | null; name: string; unit: string | null }) =>
    `${line.ingredient_id ?? line.name}:${line.unit}`;
  const items: ShoppingListItem[] = fresh.items.map((line) => {
    const saved = list.items.find((item) => key(item) === key(line));
    if (!saved) {
      return {
        ...line,
        id: newId(),
        in_menu: true,
        checked_at: null,
        checked_quantity: null,
        checked_unit: null,
      };
    }
    const grew =
      saved.checked_at &&
      (saved.checked_unit !== line.unit ||
        Number(line.quantity) > Number(saved.checked_quantity ?? 0));
    return {
      ...saved,
      ...line,
      id: saved.id,
      in_menu: true,
      checked_at: grew ? null : saved.checked_at,
      checked_quantity: saved.checked_quantity,
      checked_unit: saved.checked_unit,
    };
  });
  const gone = list.items
    .filter((item) => item.checked_at && !fresh.items.some((line) => key(line) === key(item)))
    .map((item) => ({ ...item, in_menu: false }));
  return {
    ...list,
    people_count: fresh.people_count,
    meals_without_ingredients: fresh.meals_without_ingredients,
    items: [...items, ...gone],
    version: list.version + 1,
    stale: false,
  };
}

function markStale(api: State) {
  for (const list of Object.values(api.shoppingLists)) list.stale = true;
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
      available: api.meals.filter((meal) => meal.meal_types.includes(code)).length,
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
  ingredient_id?: string;
  name?: string;
  quantity: string;
  unit: MealIngredient["unit"];
  note: string | null;
};
type MealBody = Omit<Meal, "id" | "archived_at" | "ingredients"> & {
  ingredients: MealRowPayload[];
};

function saveMeal(api: State, id: string | undefined, body: MealBody): Reply {
  const existing = id ? api.meals.find((meal) => meal.id === id) : undefined;
  if (id && !existing) return error(404, "meal_not_found");
  if (!body.name?.trim()) return fieldError("name", "blank");
  if (!body.meal_types?.length) return fieldError("meal_types", "blank");
  if (!validCount(body.servings)) return fieldError("servings", "in", { min: 1, max: 100 });
  const taken = api.meals.some(
    (meal) => meal.id !== id && normalize(meal.name) === normalize(body.name),
  );
  if (taken) return fieldError("name", "taken");
  const rows: MealIngredient[] = [];
  for (const [position, row] of body.ingredients.entries()) {
    let ingredient = row.ingredient_id
      ? api.ingredients.find((entry) => entry.id === row.ingredient_id)
      : api.ingredients.find((entry) => normalize(entry.name) === normalize(row.name ?? ""));
    if (!ingredient && row.ingredient_id) {
      return fieldError(`ingredients[${position}].ingredient_id`, "not_found");
    }
    if (row.unit === "package" && !ingredient?.package_size) {
      return fieldError(`ingredients[${position}].unit`, "package_size_unknown");
    }
    if (!ingredient) {
      ingredient = {
        id: newId(),
        name: row.name!.trim(),
        shopping_category: "uncategorized",
        buy_by: "weight",
        package_name: null,
        package_size: null,
        package_size_unit: null,
        grams_per_piece: null,
        grams_per_ml: null,
        omit_from_shopping_list: false,
        meals: [],
      };
      api.ingredients.push(ingredient);
    }
    rows.push({
      id: newId(),
      ingredient_id: ingredient.id,
      name: ingredient.name,
      quantity: storedQuantity(row.quantity),
      unit: row.unit,
      package_name: row.unit === "package" ? ingredient.package_name : null,
      note: row.note,
      position,
    });
  }
  const meal: Meal = {
    id: existing?.id ?? newId(),
    name: body.name.trim(),
    instructions: body.instructions ?? null,
    servings: body.servings,
    recipe_url: body.recipe_url ?? null,
    meal_types: body.meal_types,
    preferred_days: body.preferred_days ?? [],
    archived_at: null,
    ingredients: rows,
  };
  api.meals = existing
    ? api.meals.map((entry) => (entry.id === meal.id ? meal : entry))
    : [...api.meals, meal];
  if (existing) markStale(api);
  const warnings = api.mealWarnings;
  api.mealWarnings = [];
  return { status: existing ? 200 : 201, body: { data: meal, warnings } };
}

type IngredientBody = Partial<Omit<Ingredient, "id" | "meals">>;

function saveIngredient(api: State, id: string | undefined, body: IngredientBody): Reply {
  const existing = id ? api.ingredients.find((entry) => entry.id === id) : undefined;
  if (id && !existing) return error(404, "ingredient_not_found");
  const name = body.name ?? existing?.name ?? "";
  if (!name.trim()) return fieldError("name", "blank");
  if (
    api.ingredients.some((entry) => entry.id !== id && normalize(entry.name) === normalize(name))
  ) {
    return fieldError("name", "taken");
  }
  const merged = { ...existing, ...body };
  if (merged.buy_by === "package" && !merged.package_name) {
    return fieldError("package_name", "blank");
  }
  const ingredient: Ingredient = {
    id: existing?.id ?? newId(),
    name: name.trim(),
    shopping_category: merged.shopping_category ?? "uncategorized",
    buy_by: merged.buy_by ?? "weight",
    package_name: merged.package_name ?? null,
    package_size: merged.package_size ?? null,
    package_size_unit: merged.package_size_unit ?? null,
    grams_per_piece: merged.grams_per_piece ?? null,
    grams_per_ml: merged.grams_per_ml ?? null,
    omit_from_shopping_list: merged.omit_from_shopping_list ?? false,
    meals: [],
  };
  api.ingredients = existing
    ? api.ingredients.map((entry) => (entry.id === ingredient.id ? ingredient : entry))
    : [...api.ingredients, ingredient];
  if (existing) markStale(api);
  return { status: existing ? 200 : 201, body: { data: withIngredientMeals(api, ingredient) } };
}

function mergeIngredient(api: State, sourceId: string, intoId: unknown): Reply {
  const source = api.ingredients.find((entry) => entry.id === sourceId);
  if (!source) return error(404, "ingredient_not_found");
  if (intoId === sourceId) return error(422, "same_ingredient");
  const target = api.ingredients.find((entry) => entry.id === intoId);
  if (!target) return fieldError("into_id", "not_found");
  const packaged = api.meals.filter((meal) =>
    meal.ingredients.some((row) => row.ingredient_id === sourceId && row.unit === "package"),
  );
  if (packaged.length && !target.package_size) {
    return error(422, "package_size_required", { meal_ids: packaged.map((meal) => meal.id) });
  }
  api.meals = api.meals.map((meal) => ({
    ...meal,
    ingredients: meal.ingredients.map((row) =>
      row.ingredient_id === sourceId
        ? { ...row, ingredient_id: target.id, name: target.name }
        : row,
    ),
  }));
  api.ingredients = api.ingredients.filter((entry) => entry.id !== sourceId);
  markStale(api);
  return { status: 200, body: { data: withIngredientMeals(api, target), warnings: [] } };
}

/** The fields any mocked request may send; each route reads its own. */
type RequestBody = {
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
  into_id?: string;
  checked?: unknown;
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
        caller.joined_at = `${data.today}T12:00:00Z`;
      }
      return success(me);
    }
    if (method === "DELETE") {
      api.accountDeleted = true;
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

  if (api.accountDeleted) return data.contracts.authentication.accountRequired.response;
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

  if (path === "/meals") {
    if (method === "POST") return saveMeal(api, undefined, body as MealBody);
    const archived = url.searchParams.get("archived") === "true";
    return ok(
      api.meals
        .filter((meal) => !!meal.archived_at === archived)
        .map((meal) => liveMeal(api, meal))
        .sort((left, right) => left.name.localeCompare(right.name)),
    );
  }
  if ((match = path.match(/^\/meals\/([^/]+)$/))) {
    if (method === "PUT") return saveMeal(api, match[1], body as MealBody);
    const meal = api.meals.find((entry) => entry.id === match![1]);
    return meal ? ok(liveMeal(api, meal)) : error(404, "meal_not_found");
  }

  if (path === "/ingredients") {
    if (method === "POST") return saveIngredient(api, undefined, body as IngredientBody);
    return ok(
      api.ingredients
        .map((ingredient) => withIngredientMeals(api, ingredient))
        .sort((left, right) => left.name.localeCompare(right.name)),
    );
  }
  if ((match = path.match(/^\/ingredients\/([^/]+)\/merge$/))) {
    return mergeIngredient(api, match[1], body.into_id);
  }
  if ((match = path.match(/^\/ingredients\/([^/]+)$/))) {
    const id = match[1];
    if (method === "PATCH") return saveIngredient(api, id, body as IngredientBody);
    const ingredient = api.ingredients.find((entry) => entry.id === id);
    if (!ingredient) return error(404, "ingredient_not_found");
    if (method === "DELETE") {
      const { meals } = withIngredientMeals(api, ingredient);
      if (meals.length)
        return error(409, "ingredient_in_use", { meal_ids: meals.map((m) => m.id) });
      api.ingredients = api.ingredients.filter((entry) => entry.id !== id);
      return { status: 204 };
    }
    return ok(withIngredientMeals(api, ingredient));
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

    if (rest === "") {
      if (method === "GET") return ok(liveMenu(api, menu));
      if (!validCount(body.people_count)) {
        return fieldError("people_count", "in", { min: 1, max: 100 });
      }
      if (body.people_count !== menu.people_count) markStale(api);
      menu.people_count = body.people_count;
      return ok(liveMenu(api, menu));
    }
    if (rest === "/regenerate") {
      if (menu.week_end < String(body.date)) return error(409, "menu_in_past");
      const days = plan(api, menu.week_start, 1);
      if (!Array.isArray(days)) return days;
      menu.days = days;
      if (list) list.stale = true;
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
      if (list) list.stale = true;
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
      if (list) list.stale = true;
      cable.send({ type: "menu_changed", menu_id: menu.id });
      return ok(liveMenu(api, menu));
    }
    if (rest === "/shopping_preview") return ok(preview(api, menu));
    if (rest === "/shopping_list") {
      const headers = { "Cache-Control": "no-store", ...(list && { ETag: listEtag(list) }) };
      if (method === "GET") {
        const tag = (ifNoneMatch ?? "").replace(/^W\//, "");
        if (list && tag === listEtag(list)) return { status: 304, headers };
        return { status: 200, body: { data: list ?? null }, headers };
      }
      if (list) return { status: 200, body: { data: list }, headers };
      const started = startList(api, menu);
      api.shoppingLists[menu.id] = started;
      cable.send({ type: "list_changed", menu_id: menu.id, version: 1 });
      return { status: 201, body: { data: started }, headers: { ETag: listEtag(started) } };
    }
    if (rest === "/shopping_list/refresh") {
      if (!list) return error(404, "shopping_list_not_found");
      if (!list.stale)
        return { status: 200, body: { data: list }, headers: { ETag: listEtag(list) } };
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
          item: structuredClone(item),
        });
      }
      return ok({ item, version: list.version });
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

  await context.routeWebSocket(/^ws:\/\/127\.0\.0\.1:4174\/cable(?:\?|$)/, async (socket) => {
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
      const accepted = !api.accountDeleted && api.menus.some(({ id }) => id === menu_id);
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
      await context.route(`${API}/**`, async (route) => {
        const request = route.request();
        const cors = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type, If-None-Match",
          "Access-Control-Expose-Headers": "ETag",
        };
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
        const url = new URL(request.url());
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
          headers: { ...cors, ...reply.headers },
          ...(reply.body === undefined ? {} : { json: reply.body }),
        });
      });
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
      new URL(response.url()).pathname === listPath &&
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
