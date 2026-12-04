import { utc } from "@date-fns/utc";
import type { Page } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import {
  addDays,
  compareAsc,
  compareDesc,
  type Day,
  endOfDay,
  formatISO,
  formatRFC3339,
  getDay,
  isAfter,
  isSameDay,
  isWithinInterval,
  nextDay,
  nextMonday,
  parseISO,
  startOfDay,
} from "date-fns";

import sharedShoppingContract from "../../../docs/fixtures/shared-shopping-list.json" with { type: "json" };
import type {
  IngredientOption,
  IngredientPayload,
  IngredientShoppingProfile,
  IngredientShoppingProfilePayload,
  Meal,
  MealAssignmentChanges,
  MealAssignmentEntry,
  MealPayload,
  MeasurementReference,
  Menu,
  MenuHome,
  SharedShoppingList,
  ShoppingCheckPayload,
  ShoppingList,
} from "../../src/types";
import {
  copyScheduledDay,
  meals,
  mealTypes,
  menu,
  shoppingCategories,
  shoppingList,
  units,
} from "./data";

function nextWeekBounds(now: number) {
  const start = startOfDay(nextMonday(now, { in: utc }));
  return { start, end: endOfDay(addDays(start, 6)) };
}

function calendarDate(value: string) {
  return parseISO(value.slice(0, 10), { in: utc });
}

function scheduledDates(menu: Menu) {
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const start = calendarDate(menu.from);
  const startWeekday = getDay(start);
  return menu.days
    .filter((day) => day.meals.length)
    .map((day) => {
      const weekday = weekdays.indexOf(day.weekday.toLowerCase()) as Day;
      return weekday === startWeekday ? start : nextDay(start, weekday);
    });
}

type SaveRequest = { method: string; path: string; body: MealPayload };
type MockApi = {
  menus: Menu[];
  shoppingLists: Record<number, ShoppingList>;
  sharedShoppingLists: Record<number, SharedShoppingList>;
  shoppingStarts: number[];
  shoppingChecks: { menuId: number; itemId: number; body: ShoppingCheckPayload }[];
  shoppingCheckBarriers: Record<number, Promise<void>>;
  droppedShoppingChecks: Set<number>;
  menuSaves: { id: number; people_count: number }[];
  menuSaveError: string | null;
  menuSaveBarrier?: Promise<void>;
  mealAssignmentSaves: {
    id: number;
    language: string | undefined;
    body: { assignments: MealAssignmentChanges };
  }[];
  unusedMealReplacements: {
    id: number;
    assignmentId: number;
    language: string | undefined;
    body: Omit<MealAssignmentEntry, "assignment_id">;
  }[];
  mealAssignmentBarrier?: Promise<void>;
  mealAssignmentError?: {
    status: number;
    code?: string;
    errors?: string | Record<string, string[]>;
  };
  localizedMenus: Partial<Record<"en" | "es", Menu[]>>;
  requests: { path: string; language: string | undefined }[];
  meals: Meal[];
  ingredients: IngredientOption[];
  ingredientReferences: Record<number, MeasurementReference[]>;
  referenceSaves: { id: number; body: { references: MeasurementReference[] } }[];
  referenceSaveError: string | null;
  referenceSaveBarrier?: Promise<void>;
  ingredientProfiles: Record<number, IngredientShoppingProfile | null>;
  profileSaves: { id: number; body: IngredientShoppingProfilePayload }[];
  profileDeletes: number[];
  profileSaveError: string | null;
  profileSaveBarrier?: Promise<void>;
  ingredientSaves: { method: string; path: string; body: IngredientPayload }[];
  ingredientSaveError: string | null;
  ingredientSaveBarrier?: Promise<void>;
  ingredientDeletes: number[];
  ingredientDeleteError: string | null;
  ingredientDeleteBarrier?: Promise<void>;
  readErrors: Record<string, string>;
  reads: Record<string, number>;
  unavailable: boolean;
  generationError: string | null;
  generationNotices: string[];
  saveError: string | null;
  initialBarrier?: Promise<void>;
  readBarriers: Record<string, Promise<void>>;
  generationBarrier?: Promise<void>;
  saveBarrier?: Promise<void>;
  generationRequests: number;
  saves: SaveRequest[];
};

export const test = base.extend<{ api: MockApi; runtimeErrors: void }>({
  api: [
    async ({ page }, use) => {
      const api: MockApi = {
        menus: structuredClone([menu]),
        shoppingLists: { [menu.id]: structuredClone(shoppingList) },
        sharedShoppingLists: {},
        shoppingStarts: [],
        shoppingChecks: [],
        shoppingCheckBarriers: {},
        droppedShoppingChecks: new Set(),
        localizedMenus: {},
        menuSaves: [],
        menuSaveError: null,
        mealAssignmentSaves: [],
        unusedMealReplacements: [],
        requests: [],
        meals: structuredClone(meals),
        ingredients: [
          { id: 1, name: "Egg" },
          { id: 2, name: "Tomato" },
        ],
        ingredientReferences: {},
        referenceSaves: [],
        referenceSaveError: null,
        ingredientProfiles: {},
        profileSaves: [],
        profileDeletes: [],
        profileSaveError: null,
        ingredientSaves: [],
        ingredientSaveError: null,
        ingredientDeletes: [],
        ingredientDeleteError: null,
        readErrors: {},
        readBarriers: {},
        reads: {},
        unavailable: false,
        generationError: null,
        generationNotices: [],
        saveError: null,
        generationRequests: 0,
        saves: [],
      };
      let nextShoppingListId = 100;
      let nextShoppingItemId = 1000;
      function liveShoppingList(id: number) {
        const list = api.shoppingLists[id];
        if (!list) return;
        return {
          ...list,
          items: list.items.map((item) => {
            const ingredient = api.ingredients.find((entry) => entry.id === item.ingredient_id);
            return {
              ...item,
              name: ingredient?.name ?? item.name,
              shopping_category: ingredient?.shopping_category ?? item.shopping_category,
            };
          }),
        };
      }
      // Keep weekday ordering and date labels independent of the machine's clock.
      await page.clock.setFixedTime(new Date("2026-10-21T12:00:00Z"));
      await page.addInitScript(() => {
        const ClockDate = window.Date;
        const NativeDate = ClockDate.prototype.constructor as DateConstructor;
        if (ClockDate === NativeDate) return;

        // Playwright's clock returns a plain Date from super(), losing date-fns' UTC subclass.
        const subclassableDate: DateConstructor = new Proxy(ClockDate, {
          construct(target, args, newTarget) {
            if (newTarget === subclassableDate) return Reflect.construct(target, args);
            return Reflect.construct(NativeDate, args.length ? args : [target.now()], newTarget);
          },
        });
        window.Date = subclassableDate;
      });
      // Browser tests must also work without access to Google Fonts.
      await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
      // Tests that exercise Cable install their own protocol responses.
      await page.routeWebSocket(
        `ws://127.0.0.1:4174${sharedShoppingContract.realtime.path}`,
        () => {},
      );
      await page.route("http://127.0.0.1:4174/**", async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const path = url.pathname;
        const headers = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        };
        if (request.method() === "OPTIONS") {
          await route.fulfill({ status: 204, headers });
          return;
        }
        const language = request.headers()["accept-language"];
        api.requests.push({ path, language });
        if (api.unavailable) {
          await route.abort();
          return;
        }
        const respond = (data: unknown) => route.fulfill({ json: { data }, headers });
        const fail = (errors: string) => route.fulfill({ status: 422, json: { errors }, headers });
        const sharedPath = path.match(/^\/menus\/(\d+)\/shared_shopping_list(?:\/items\/(\d+))?$/);
        if (sharedPath) {
          const menuId = Number(sharedPath[1]);
          const itemId = Number(sharedPath[2]);
          const method = request.method();
          const sharedHeaders = { ...headers, "Cache-Control": "no-store" };
          const contractError = (
            error: "missingMenu" | "missingList" | "missingItem" | "invalidCheck",
          ) => {
            const { status, body } = sharedShoppingContract[error].response;
            return route.fulfill({ status, json: body, headers: sharedHeaders });
          };
          if (method === "GET") {
            api.reads[path] = (api.reads[path] ?? 0) + 1;
            await api.initialBarrier;
            const menuExists = api.menus.some((entry) => entry.id === menuId);
            const saved = api.sharedShoppingLists[menuId];
            const body = saved
              ? { data: structuredClone(saved) }
              : sharedShoppingContract.beforeStart.response.body;
            await api.readBarriers[path];
            if (api.readErrors[path]) return void (await fail(api.readErrors[path]));
            if (!menuExists) return void (await contractError("missingMenu"));
            return void (await route.fulfill({ json: body, headers: sharedHeaders }));
          }
          const selected = api.menus.find((entry) => entry.id === menuId);
          if (!selected) return void (await contractError("missingMenu"));
          const saved = api.sharedShoppingLists[menuId];
          if (method === "POST") {
            api.shoppingStarts.push(menuId);
            if (saved) return void (await respond(saved));
            const live = liveShoppingList(menuId);
            const snapshot: SharedShoppingList = {
              id: nextShoppingListId++,
              menu_id: menuId,
              from: selected.from,
              to: selected.to,
              people_count: live?.people_count ?? selected.people_count,
              categories: live?.categories ?? shoppingCategories,
              meals_without_ingredients: live?.meals_without_ingredients ?? [],
              items:
                live?.items.map((item) => ({
                  id: nextShoppingItemId++,
                  ingredient_id: item.ingredient_id,
                  name: item.name,
                  shopping_category: item.shopping_category,
                  quantity: item.quantity,
                  unit: item.unit,
                  ...(item.presentation && { presentation: item.presentation }),
                  checked_at: null,
                })) ?? [],
            };
            api.sharedShoppingLists[menuId] = structuredClone(snapshot);
            return void (await route.fulfill({ status: 201, json: { data: snapshot }, headers }));
          }
          if (method === "PATCH") {
            const body = request.postDataJSON() as ShoppingCheckPayload;
            api.shoppingChecks.push({ menuId, itemId, body });
            if (typeof body.checked !== "boolean")
              return void (await contractError("invalidCheck"));
            if (!saved) return void (await contractError("missingList"));
            const item = saved.items.find((entry) => entry.id === itemId);
            if (!item) return void (await contractError("missingItem"));
            if (body.checked !== Boolean(item.checked_at)) {
              item.checked_at = body.checked
                ? sharedShoppingContract.check.response.body.data.checked_at
                : null;
            }
            const acknowledgment = { ...item };
            await api.shoppingCheckBarriers[itemId];
            if (api.droppedShoppingChecks.delete(itemId)) return void (await route.abort());
            return void (await respond(acknowledgment));
          }
        }
        const withPackageSizes = (meal: Meal): Meal => ({
          ...meal,
          ingredients: meal.ingredients.map((row) => {
            if (!units.some((unit) => unit.code === row.unit && unit.dimension === "package"))
              return row;
            const profile = row.ingredient_id
              ? api.ingredientProfiles[row.ingredient_id]
              : undefined;
            return {
              ...row,
              package_quantity: profile?.mode === "package" ? profile.package_quantity : null,
              package_unit: profile?.mode === "package" ? profile.package_unit : null,
            };
          }),
        });
        if (request.method() === "GET") {
          api.reads[path] = (api.reads[path] ?? 0) + 1;
          await api.initialBarrier;
          await api.readBarriers[path];
          if (api.readErrors[path]) return void (await fail(api.readErrors[path]));
          const candidatePath = path.match(
            /^\/menus\/(\d+)\/meal_assignments\/(\d+)\/replacement_candidates$/,
          );
          if (candidatePath) {
            const selected = api.menus.find((menu) => menu.id === Number(candidatePath[1]));
            const rows = selected?.days.flatMap((day) => day.meals) ?? [];
            const slot = rows.find((meal) => meal.assignment_id === Number(candidatePath[2]));
            if (!slot) {
              const code = selected ? "assignment_not_found" : "menu_not_found";
              return void (await route.fulfill({ status: 404, json: { code }, headers }));
            }
            const candidates = api.meals
              .filter(
                (meal) =>
                  slot.meal_type &&
                  meal.meal_types.includes(slot.meal_type) &&
                  !rows.some((scheduled) => scheduled.id === meal.id),
              )
              .map(({ id, name }) => ({ id, name }));
            return void (await respond(candidates));
          }
          if (/^\/ingredients\/\d+\/measurement_references$/.test(path)) {
            return void (await respond(api.ingredientReferences[Number(path.split("/")[2])] ?? []));
          }
          if (/^\/ingredients\/\d+\/shopping_profile$/.test(path)) {
            const id = Number(path.split("/")[2]);
            const profile = api.ingredientProfiles[id];
            const weight = api.ingredientReferences[id]?.find(
              (reference) => reference.kind === "piece_weight",
            );
            return void (await respond(
              profile && weight
                ? {
                    ...profile,
                    piece_weight: {
                      quantity: weight.quantity,
                      reference_quantity: weight.reference_quantity,
                    },
                  }
                : (profile ?? null),
            ));
          }
          const menus = (api.localizedMenus[language === "es" ? "es" : "en"] ?? api.menus).map(
            (menu) => ({
              ...menu,
              days: menu.days.map((day) => ({ ...day, meals: day.meals.map(withPackageSizes) })),
            }),
          );
          if (path === "/menus/home" || path === "/menus/summaries") {
            const ordered = [...menus].sort(
              (left, right) =>
                compareDesc(parseISO(left.from), parseISO(right.from)) || right.id - left.id,
            );
            if (path === "/menus/summaries")
              return void (await respond(ordered.map(({ id, from, to }) => ({ id, from, to }))));
            const date = calendarDate(url.searchParams.get("date")!);
            const week = nextWeekBounds(await page.evaluate(() => Date.now()));
            const currentMenu =
              ordered.find((menu) =>
                isWithinInterval(date, {
                  start: calendarDate(menu.from),
                  end: calendarDate(menu.to),
                }),
              ) ?? null;
            const nextMealDate =
              currentMenu && !scheduledDates(currentMenu).some((day) => isSameDay(day, date))
                ? ordered
                    .flatMap((menu) => {
                      const end = calendarDate(menu.to);
                      return scheduledDates(menu).filter(
                        (day) => isAfter(day, date) && !isAfter(day, end),
                      );
                    })
                    .sort(compareAsc)[0]
                : null;
            return void (await respond({
              current_menu: currentMenu,
              next_week: {
                from: formatISO(week.start, { representation: "date" }),
                to: formatISO(week.end, { representation: "date" }),
              },
              next_week_menu_id:
                ordered.find((menu) => isWithinInterval(calendarDate(menu.from), week))?.id ?? null,
              next_meal_date: nextMealDate
                ? formatISO(nextMealDate, { representation: "date" })
                : null,
              has_saved_menus: menus.length > 0,
              has_meals: api.meals.length > 0,
            } satisfies MenuHome));
          }
          if (/^\/menus\/\d+$/.test(path)) {
            const id = Number(path.split("/")[2]);
            const selected = menus.find((menu) => menu.id === id);
            if (selected) return void (await respond(selected));
            return void (await route.fulfill({
              status: 404,
              json: { errors: `Menu with id ${id} not found` },
              headers,
            }));
          }
          if (path === "/meals") return void (await respond(api.meals.map(withPackageSizes)));
          if (/^\/meals\/\d+$/.test(path)) {
            const meal = api.meals.find((meal) => meal.id === Number(path.split("/").pop()));
            return void (await respond(meal && withPackageSizes(meal)));
          }
          if (path === "/shopping_categories") return void (await respond(shoppingCategories));
          if (/^\/menus\/\d+\/shopping_list$/.test(path)) {
            const id = Number(path.split("/")[2]);
            const list = liveShoppingList(id);
            if (!list)
              return void (await route.fulfill({
                status: 404,
                json: { errors: `Menu with id ${id} not found` },
                headers,
              }));
            return void (await respond(list));
          }
          if (path === "/meal_types") return void (await respond(mealTypes));
          if (path === "/units") return void (await respond(units));
          if (path === "/ingredients")
            return void (await respond(
              api.ingredients.map((ingredient) => ({
                ...ingredient,
                shopping_category: ingredient.shopping_category ?? "uncategorized",
                meals: api.meals
                  .filter((meal) =>
                    meal.ingredients.some((row) => row.ingredient_id === ingredient.id),
                  )
                  .map(({ id, name }) => ({ id, name })),
              })),
            ));
        }
        const unusedMealPath =
          request.method() === "POST" &&
          path.match(/^\/menus\/\d+\/meal_assignments\/(\d+)\/replace_with_unused_meal$/);
        if (
          unusedMealPath ||
          (/^\/menus\/\d+\/meal_assignments$/.test(path) && request.method() === "PATCH")
        ) {
          const id = Number(path.split("/")[2]);
          let assignments: MealAssignmentChanges;
          if (unusedMealPath) {
            const assignmentId = Number(unusedMealPath[1]);
            const body = request.postDataJSON() as Omit<MealAssignmentEntry, "assignment_id">;
            api.unusedMealReplacements.push({ id, assignmentId, language, body });
            assignments = [{ assignment_id: assignmentId, ...body }];
          } else {
            const body = request.postDataJSON() as { assignments: MealAssignmentChanges };
            api.mealAssignmentSaves.push({ id, language, body });
            assignments = body.assignments;
          }
          await api.mealAssignmentBarrier;
          if (api.mealAssignmentError) {
            const { status, code, errors } = api.mealAssignmentError;
            return void (await route.fulfill({ status, json: { code, errors }, headers }));
          }
          const selected = api.menus.find((menu) => menu.id === id);
          if (!selected) return void (await fail("Menu not found"));
          const rows = selected.days.flatMap((day) => day.meals);
          if (unusedMealPath && rows.some((meal) => meal.id === assignments[0].meal_id)) {
            return void (await route.fulfill({
              status: 409,
              json: { code: "meal_already_scheduled" },
              headers,
            }));
          }
          const replacements = assignments.map((entry) => ({
            entry,
            current: rows.find((meal) => meal.assignment_id === entry.assignment_id),
            incoming: (assignments.length === 1 ? api.meals : rows).find(
              (meal) => meal.id === entry.meal_id,
            ),
          }));
          if (
            replacements.some(
              ({ entry, current, incoming }) => current?.id !== entry.expected_meal_id || !incoming,
            )
          )
            return void (await fail("Invalid mocked meal assignment"));

          for (const menus of [api.menus, ...Object.values(api.localizedMenus)]) {
            const menu = menus?.find((menu) => menu.id === id);
            if (!menu) continue;
            menu.days = menu.days.map((day) => ({
              ...day,
              meals: day.meals.map((meal) => {
                const incoming = replacements.find(
                  ({ entry }) => entry.assignment_id === meal.assignment_id,
                )?.incoming;
                return incoming
                  ? {
                      ...withPackageSizes(incoming),
                      assignment_id: meal.assignment_id,
                      meal_type_id: meal.meal_type_id,
                      meal_type: meal.meal_type,
                    }
                  : meal;
              }),
            }));
          }
          const localized = api.localizedMenus[language === "es" ? "es" : "en"];
          return void (await respond(localized?.find((menu) => menu.id === id) ?? selected));
        }
        if (/^\/menus\/\d+$/.test(path) && request.method() === "PATCH") {
          const id = Number(path.split("/")[2]);
          const { people_count } = request.postDataJSON() as { people_count: number };
          api.menuSaves.push({ id, people_count });
          await api.menuSaveBarrier;
          if (api.menuSaveError) return void (await fail(api.menuSaveError));
          const menu = api.menus.find((item) => item.id === id);
          if (!menu) return void (await fail("Menu not found"));
          menu.people_count = people_count;
          for (const menus of Object.values(api.localizedMenus)) {
            const localized = menus?.find((item) => item.id === id);
            if (localized) localized.people_count = people_count;
          }
          return void (await respond(menu));
        }
        if (path === "/menus/generate" && request.method() === "POST") {
          api.generationRequests++;
          const requestTime = await page.evaluate(() => Date.now());
          await api.generationBarrier;
          if (api.generationError) return void (await fail(api.generationError));
          const week = nextWeekBounds(requestTime);
          const startsInWeek = (item: Menu) =>
            isWithinInterval(parseISO(item.from, { in: utc }), week);
          const existing = api.menus.find(startsInWeek);
          const id = Math.max(menu.id, ...api.menus.map((item) => item.id)) + 1;
          const generated = {
            ...menu,
            id,
            days: menu.days.map((day) => copyScheduledDay(day, id)),
            from: formatRFC3339(week.start, { fractionDigits: 3 }),
            to: formatRFC3339(week.end, { fractionDigits: 3 }),
            people_count: existing?.people_count ?? 1,
            generation_notices: api.generationNotices,
          };
          for (const replaced of api.menus.filter(startsInWeek)) {
            delete api.sharedShoppingLists[replaced.id];
          }
          api.menus = [generated, ...api.menus.filter((item) => !startsInWeek(item))];
          return void (await respond(generated));
        }
        if (
          /^\/ingredients\/\d+\/measurement_references$/.test(path) &&
          request.method() === "PUT"
        ) {
          const id = Number(path.split("/")[2]);
          const body = request.postDataJSON() as { references: MeasurementReference[] };
          api.referenceSaves.push({ id, body });
          await api.referenceSaveBarrier;
          if (api.referenceSaveError) return void (await fail(api.referenceSaveError));
          api.ingredientReferences[id] = body.references;
          return void (await respond(body.references));
        }
        if (/^\/ingredients\/\d+\/shopping_profile$/.test(path) && request.method() === "PUT") {
          const id = Number(path.split("/")[2]);
          const body = request.postDataJSON() as IngredientShoppingProfilePayload;
          api.profileSaves.push({ id, body });
          await api.profileSaveBarrier;
          if (api.profileSaveError) return void (await fail(api.profileSaveError));
          if (body.piece_weight !== undefined) {
            const previous = api.ingredientReferences[id]?.find(
              (reference) => reference.kind === "piece_weight",
            );
            const references = (api.ingredientReferences[id] ?? []).filter(
              (reference) => reference.kind !== "piece_weight",
            );
            if (body.piece_weight) {
              references.push(
                previous &&
                  previous.quantity === body.piece_weight.quantity &&
                  previous.reference_quantity === body.piece_weight.reference_quantity
                  ? previous
                  : {
                      kind: "piece_weight",
                      ...body.piece_weight,
                      source: "User-provided buying weight",
                      description: "Weight entered in buying setup",
                      approximate: true,
                    },
              );
            }
            api.ingredientReferences[id] = references;
          }
          const profile = { ...api.ingredientProfiles[id], ...body, ingredient_id: id };
          const weight = api.ingredientReferences[id]?.find(
            (reference) => reference.kind === "piece_weight",
          );
          if (weight)
            profile.piece_weight = {
              quantity: weight.quantity,
              reference_quantity: weight.reference_quantity,
            };
          api.ingredientProfiles[id] = profile;
          return void (await respond(profile));
        }
        if (/^\/ingredients\/\d+\/shopping_profile$/.test(path) && request.method() === "DELETE") {
          const id = Number(path.split("/")[2]);
          api.profileDeletes.push(id);
          if (api.profileSaveError) return void (await fail(api.profileSaveError));
          api.ingredientProfiles[id] = null;
          return void (await respond(true));
        }
        if (/^\/ingredients\/\d+$/.test(path) && request.method() === "DELETE") {
          const id = Number(path.split("/").pop());
          api.ingredientDeletes.push(id);
          await api.ingredientDeleteBarrier;
          if (api.ingredientDeleteError) return void (await fail(api.ingredientDeleteError));
          if (api.meals.some((meal) => meal.ingredients.some((row) => row.ingredient_id === id))) {
            return void (await fail(
              "Cannot delete an ingredient used by meals. Remove it from those meals first.",
            ));
          }
          api.ingredients = api.ingredients.filter((ingredient) => ingredient.id !== id);
          return void (await respond(true));
        }
        if (
          (path === "/ingredients" && request.method() === "POST") ||
          (/^\/ingredients\/\d+$/.test(path) && request.method() === "PUT")
        ) {
          const body = request.postDataJSON() as IngredientPayload;
          api.ingredientSaves.push({ method: request.method(), path, body });
          await api.ingredientSaveBarrier;
          if (api.ingredientSaveError) return void (await fail(api.ingredientSaveError));
          const id =
            request.method() === "POST"
              ? Math.max(0, ...api.ingredients.map((item) => item.id)) + 1
              : Number(path.split("/").pop());
          const ingredient = {
            id,
            name: body.name.trim(),
            shopping_category: body.shopping_category ?? ("uncategorized" as const),
          };
          api.ingredients = [...api.ingredients.filter((item) => item.id !== id), ingredient];
          const rename = (meal: Meal): Meal => ({
            ...meal,
            ingredients: meal.ingredients.map((row) =>
              row.ingredient_id === id ? { ...row, name: ingredient.name } : row,
            ),
          });
          api.meals = api.meals.map(rename);
          api.menus = api.menus.map((menu) => ({
            ...menu,
            days: menu.days.map((day) => ({ ...day, meals: day.meals.map(rename) })),
          }));
          return void (await respond({
            ...ingredient,
            meals: api.meals
              .filter((meal) => meal.ingredients.some((row) => row.ingredient_id === id))
              .map(({ id, name }) => ({ id, name })),
          }));
        }
        if (
          (path === "/meals" && request.method() === "POST") ||
          (/^\/meals\/\d+$/.test(path) && request.method() === "PUT")
        ) {
          const body = request.postDataJSON() as MealPayload;
          api.saves.push({ method: request.method(), path, body });
          await api.saveBarrier;
          if (api.saveError) return void (await fail(api.saveError));
          const savedMeal: Meal = {
            ...body,
            servings: Number(body.servings),
            ingredients: body.ingredients.map((row) => {
              let ingredient = row.ingredient_id
                ? api.ingredients.find((item) => item.id === row.ingredient_id)
                : api.ingredients.find(
                    (item) => item.name.toLowerCase() === row.name?.trim().toLowerCase(),
                  );
              if (!ingredient) {
                if (!row.name) throw new Error("Unknown ingredient ID in mocked save");
                ingredient = {
                  id: Math.max(0, ...api.ingredients.map((item) => item.id)) + 1,
                  name: row.name.trim(),
                };
                api.ingredients.push(ingredient);
              }
              if (row.ingredient_package) {
                api.ingredientProfiles[ingredient.id] = {
                  ingredient_id: ingredient.id,
                  mode: "package",
                  shopping_unit: row.unit,
                  package_quantity: row.ingredient_package.quantity,
                  package_unit: row.ingredient_package.unit,
                };
              }
              const quantity =
                ({ "1/2": "0.5", "½": "0.5", "1 ½": "1.5" } as Record<string, string>)[
                  row.quantity
                ] ?? row.quantity;
              return {
                quantity,
                unit: row.unit,
                preparation_note: row.preparation_note,
                name: ingredient.name,
                ingredient_id: ingredient.id,
              };
            }),
            id: request.method() === "POST" ? 4 : Number(path.split("/").pop()),
            meal_types: mealTypes
              .filter(([, id]) => body.meal_type_ids.includes(id))
              .map(([name]) => name),
          };
          api.meals = api.meals.some((meal) => meal.id === savedMeal.id)
            ? api.meals.map((meal) => (meal.id === savedMeal.id ? savedMeal : meal))
            : [...api.meals, savedMeal];
          const updateMenu = (menu: Menu): Menu => ({
            ...menu,
            days: menu.days.map((day) => ({
              ...day,
              meals: day.meals.map((meal) =>
                meal.id === savedMeal.id ? { ...meal, ...savedMeal } : meal,
              ),
            })),
          });
          api.menus = api.menus.map(updateMenu);
          for (const locale of ["en", "es"] as const) {
            if (api.localizedMenus[locale]) {
              api.localizedMenus[locale] = api.localizedMenus[locale].map(updateMenu);
            }
          }
          return void (await respond(withPackageSizes(savedMeal)));
        }
        throw new Error(`Unexpected API request: ${request.method()} ${path}`);
      });
      await use(api);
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

export async function navigateTo(
  page: Page,
  name: "My menu" | "My meals" | "My Ingredients" | "Saved Menus",
) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const destination = {
    "My menu": "/",
    "My meals": "/meals",
    "My Ingredients": "/ingredients",
    "Saved Menus": "/saved-menus",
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
  await page.getByRole("button", { name, exact: true }).click();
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

export async function finishIngredientSave(page: Page) {
  await expect(
    editorScreen(page).getByRole("button", { name: /^(Save ingredient|Guardar ingrediente)$/ }),
  ).toBeEnabled();
  await editorScreen(page)
    .getByRole("button", { name: /^(Back|Volver)$/ })
    .click();
}
