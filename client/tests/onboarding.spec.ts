import type { Locator, Page } from "@playwright/test";

import type { Meal } from "@api/types";

import {
  cancelEditor,
  editorScreen,
  expect,
  navigateTo,
  saveNewRecipe,
  test,
} from "./fixtures/app";
import { contracts, cookbook, menuForWeek } from "./fixtures/data";

const names = {
  en: {
    people: "How many people eat at home?",
    next: "Continue",
    breakfast: "What do you have for breakfast?",
    lunch: "What do you have for lunch?",
    dinner: "What do you have for dinner?",
    continue: "Continue with 1",
    skip: "Skip step",
    add: "Add recipes",
    retry: "Try again",
    preparing: "Preparing…",
    groups: ["Breakfast", "Lunch", "Dinner"],
    preview: /^Preview /,
    close: "Close",
    back: "Back",
    write: "Write my own recipe",
    plan: "Plan my week",
    ready: "Your week is ready",
    list: "View shopping list",
    goal: (count: number) => `${count} of 7 dishes`,
  },
  es: {
    people: "¿Cuántos comen en casa?",
    next: "Seguir",
    breakfast: "¿Qué desayunan?",
    lunch: "¿Qué comen a mediodía?",
    dinner: "¿Qué cenan?",
    continue: "Seguir con 1",
    skip: "Saltar paso",
    add: "Agregar recetas",
    retry: "Reintentar",
    preparing: "Preparando…",
    groups: ["Desayuno", "Comida", "Cena"],
    preview: /^Ver receta de /,
    close: "Cerrar",
    back: "Atrás",
    write: "Escribir una receta mía",
    plan: "Planear semana",
    ready: "Tu semana está lista",
    list: "Ver lista de compras",
    goal: (count: number) => `${count} de 7 platillos`,
  },
};

const sample = cookbook();
const breakfast = sample.find(({ code }) => code === "huevos_mexicana")!;
const lunch = sample.find(({ code }) => code === "tinga_pollo")!;
const dinner = sample.find(({ code }) => code === "sopa_fideo")!;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dish = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const actionBar = (page: Page) => page.locator('[data-slot="action-bar"]');
const now = new Date("2026-12-13T12:00:00Z");
const weekStart = "2026-12-07";
const breakfastCopy = contracts.cookbook.copy.response.body.data.created[0] as Meal;

async function changeDate(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(date));
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  });
}

async function selectDay(page: Page, locale: "en" | "es") {
  const labels = names[locale];
  await button(page, labels.next).click();
  await dish(page, breakfast[`name_${locale}`]).click();
  await button(page, labels.continue).click();
  await dish(page, lunch[`name_${locale}`]).click();
  await button(page, labels.continue).click();
  await dish(page, dinner[`name_${locale}`]).click();
}

for (const locale of ["en", "es"] as const) {
  const labels = names[locale];
  test(`onboards in ${locale}, remembers selections on Back, and plans this week on a Sunday`, async ({
    page,
    api,
  }) => {
    api.startEmptyHousehold();
    // The cookbook excerpt and the ingredient library represent different households.
    // Match the shared tomato row by its catalog ID for the generated shopping list.
    const tomato = api.ingredients.find(({ name_en }) => name_en === "Tomato")!;
    tomato.id = breakfast.ingredients.find(({ name_en }) => name_en === "Tomato")!.ingredient_id;
    await page.addInitScript((language) => localStorage.setItem("comal.locale", language), locale);
    await page.clock.setFixedTime(now);
    await page.goto("/");
    await expect(heading(page, labels.people)).toBeFocused();
    await expect(page.getByRole("banner")).toHaveCount(0);
    const people = api.settings.default_people_count + 1;
    await button(
      page,
      locale === "es" ? "Cocinar para una persona más" : "Cook for one more person",
    ).click();
    await expect.poll(() => api.settings.default_people_count).toBe(people);
    const next = button(page, labels.next);
    await expect(next).toBeEnabled();
    await next.press("Enter");
    await expect(heading(page, labels.breakfast)).toBeFocused();
    await expect(
      page.getByRole("status").filter({ hasText: locale === "es" ? "Paso 2 de 4" : "Step 2 of 4" }),
    ).toBeAttached();
    await expect(
      actionBar(page).getByRole("button", { name: labels.skip, exact: true }),
    ).toBeEnabled();
    const selectionProgress = actionBar(page).getByRole("status");
    await expect(selectionProgress).toHaveText(labels.goal(0));

    const preview = button(
      page,
      locale === "es" ? `Ver receta de ${breakfast.name_es}` : `Preview ${breakfast.name_en}`,
    );
    await preview.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName(breakfast[`name_${locale}`]);
    await expect(dialog.getByText(breakfast[`instructions_${locale}`])).toBeVisible();
    await expect(
      dialog.getByText(breakfast.ingredients[0][`name_${locale}`], { exact: false }).first(),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(preview).toBeFocused();

    const eggs = dish(page, breakfast[`name_${locale}`]);
    await eggs.press("Space");
    await expect(eggs).toBeChecked();
    await expect(selectionProgress).toBeVisible();
    await expect(selectionProgress).toHaveText(labels.goal(1));
    const continueButton = button(page, labels.continue);
    await continueButton.focus();
    await eggs.evaluate((checkbox: HTMLElement) => checkbox.click());
    await expect(button(page, labels.skip)).toBeFocused();
    await eggs.evaluate((checkbox: HTMLElement) => checkbox.click());
    await expect(continueButton).toBeFocused();
    await continueButton.click();
    await expect(heading(page, labels.lunch)).toBeFocused();
    await page.goBack();
    await expect(heading(page, labels.breakfast)).toBeFocused();
    await expect(eggs).toBeChecked();
    await button(page, labels.back).click();
    await expect(heading(page, labels.people)).toBeFocused();

    await button(page, labels.next).click();
    await expect(eggs).toBeChecked();
    await button(page, labels.continue).click();
    await dish(page, lunch[`name_${locale}`]).click();
    await button(page, labels.continue).click();
    await expect(heading(page, labels.dinner)).toBeFocused();
    await dish(page, dinner[`name_${locale}`]).click();
    await expect(selectionProgress).toHaveText(labels.goal(1));
    await button(page, labels.plan).click();
    await expect(heading(page, labels.ready)).toBeFocused();
    await expect(page.getByRole("banner")).toBeVisible();

    expect(api.calls("POST", "/cookbook/copies").map(({ body }) => body)).toEqual([
      { codes: [breakfast.code, lunch.code, dinner.code], locale },
    ]);
    expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
      { week_start: weekStart },
    ]);
    expect(api.menus[0].people_count).toBe(people);
    expect(api.menus[0].days).toHaveLength(7);
    for (const day of api.menus[0].days)
      expect(new Set(day.slots.map(({ meal }) => meal.id)).size).toBe(3);
    await page.getByRole("link", { name: labels.list }).click();
    await expect(page).toHaveURL(/\/menus\/[^/]+\/shopping-list$/);
    await expect(
      page.getByText(locale === "es" ? "Tomate" : "Tomato", { exact: true }),
    ).toBeVisible();
  });
}

test("keeps selections when another member adds a recipe and the week changes", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await page.clock.setFixedTime(now);
  await page.goto("/");
  await selectDay(page, "en");
  api.meals.push(structuredClone(breakfastCopy));
  api.cookbookCopies.set(breakfast.code, breakfastCopy.id);
  const refreshed = page.waitForResponse((response) =>
    response.url().endsWith("/api/home?date=2026-12-14"),
  );
  await changeDate(page, "2026-12-14T00:01:00Z");
  await refreshed;
  await expect(button(page, names.en.plan)).toBeEnabled();
  await expect(dish(page, dinner.name_en)).toBeChecked();
  await button(page, names.en.back).click();
  await expect(dish(page, lunch.name_en)).toBeChecked();
  await button(page, names.en.back).click();
  const row = page.getByRole("listitem").filter({ hasText: breakfast.name_en });
  await expect(row.getByText("Added", { exact: true })).toBeVisible();
  await expect(row.getByRole("checkbox")).toBeChecked();
  await expect(row.getByRole("checkbox")).toBeDisabled();
  await button(page, names.en.continue).click();
  await button(page, names.en.continue).click();
  await button(page, names.en.plan).click();
  await expect(heading(page, names.en.ready)).toBeVisible();
  expect(api.calls("POST", "/cookbook/copies")[0].body).toEqual({
    codes: [lunch.code, dinner.code],
    locale: "en",
  });
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
    { week_start: "2026-12-14" },
  ]);
});

test("plans the current week when a copy crosses midnight on Sunday", async ({ page, api }) => {
  api.startEmptyHousehold();
  await page.clock.setFixedTime(now);
  await page.goto("/");
  await selectDay(page, "en");
  const copying = api.hold("POST", "/cookbook/copies");
  await button(page, names.en.plan).click();
  try {
    await copying.reached;
    await changeDate(page, "2026-12-14T00:01:00Z");
    await expect(heading(page, names.en.dinner)).toBeVisible();
  } finally {
    copying.release();
  }
  await expect(heading(page, names.en.ready)).toBeVisible();
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
    { week_start: "2026-12-14" },
  ]);
});

test("counts saved dishes after a lost copy reply and finishes with the edited selection", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  api.override(
    "POST",
    "/cookbook/copies",
    () => {
      api.meals.push(structuredClone(breakfastCopy));
      api.cookbookCopies.set(breakfast.code, breakfastCopy.id);
      return "abort";
    },
    1,
  );
  await page.goto("/");
  await button(page, names.en.next).click();
  await dish(page, breakfast.name_en).click();
  await button(page, names.en.continue).click();
  await button(page, names.en.skip).click();
  await button(page, "Add recipes").click();
  await expect(button(page, "Try again")).toBeVisible();
  await changeDate(page, "2026-12-10T12:00:00Z");
  await button(page, names.en.back).click();
  await button(page, names.en.back).click();
  const row = page.getByRole("listitem").filter({ hasText: breakfast.name_en });
  await expect(row.getByText("Added", { exact: true })).toBeVisible();
  await button(page, names.en.continue).click();
  await dish(page, lunch.name_en).click();
  await button(page, names.en.continue).click();
  await dish(page, dinner.name_en).click();
  await expect(button(page, names.en.plan)).toBeEnabled();
  await button(page, names.en.plan).click();
  await expect(heading(page, names.en.ready)).toBeVisible();
  expect(api.calls("POST", "/cookbook/copies").map(({ body }) => body)).toEqual([
    { codes: [breakfast.code], locale: "en" },
    { codes: [lunch.code, dinner.code], locale: "en" },
  ]);
  expect(api.meals).toHaveLength(3);
});

test("waits for fresh Home data before redirecting to the cookbook", async ({ page, api }) => {
  api.startEmptyHousehold();
  api.menus = [menuForWeek("2026-11-30", 92)];
  await page.goto("/saved-menus");
  const pastWeek = page.locator(`a[href="/menus/${api.menus[0].id}"]`);
  await expect(pastWeek).toBeVisible();
  await expect(button(page, "Plan this week")).toBeEnabled();
  const refresh = api.hold("GET", "/home");
  api.meals.push(structuredClone(breakfastCopy));
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  try {
    await navigateTo(page, "My menu");
    await refresh.reached;
    await expect(heading(page, "This week")).toBeVisible();
  } finally {
    refresh.release();
  }
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("keeps the saved count and restarts at the first step on reload", async ({ page, api }) => {
  api.startEmptyHousehold();
  const people = api.settings.default_people_count + 1;
  await page.goto("/");
  const failure = api.override("PATCH", "/settings", "abort", 1);
  await button(page, "Cook for one more person").click();
  await button(page, "Try again").click();
  failure.stop();
  await expect.poll(() => api.settings.default_people_count).toBe(people);
  await button(page, names.en.next).click();
  await dish(page, breakfast.name_en).click();
  await page.reload();
  await expect(heading(page, names.en.people)).toBeFocused();
  await expect(page.getByRole("group", { name: "How many people eat at home?" })).toContainText(
    String(people),
  );
  await button(page, names.en.next).click();
  await expect(dish(page, breakfast.name_en)).not.toBeChecked();
});

test("drops the old preview when the household count changes and saves the scaled recipe", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await page.goto("/");
  await button(page, names.en.next).click();
  const preview = button(page, `Preview ${breakfast.name_en}`);
  await preview.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("2 servings", { exact: true })).toBeVisible();
  await expect(dialog.getByText("4 pieces", { exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, names.en.back).click();
  await button(page, "Cook for one more person").click();

  const hold = api.hold("GET", "/cookbook");
  await button(page, names.en.next).click();
  await hold.reached;
  await expect(page.getByRole("status", { name: "Loading cookbook" })).toBeVisible();
  await expect(preview).toHaveCount(0);
  hold.release();
  await preview.click();
  await expect(dialog.getByText("3 servings", { exact: true })).toBeVisible();
  await expect(dialog.getByText("6 pieces", { exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await dish(page, breakfast.name_en).click();
  await button(page, names.en.continue).click();
  await button(page, names.en.skip).click();
  await button(page, "Add recipes").click();
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  expect(api.meals[0]).toMatchObject({
    servings: 3,
    ingredients: expect.arrayContaining([
      expect.objectContaining({ name_en: "Egg", quantity: "6" }),
    ]),
  });
});

test("shows a skeleton, retries a cookbook error, and offers the editor throughout", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  const hold = api.hold("GET", "/cookbook");
  const failed = api.override("GET", "/cookbook", "abort");
  await page.goto("/");
  await button(page, names.en.next).click();
  await hold.reached;
  await expect(page.getByRole("status", { name: "Loading cookbook" })).toBeVisible();
  await expect(button(page, names.en.write)).toBeEnabled();
  await expect(button(page, names.en.skip)).toBeDisabled();
  hold.release();
  await expect(button(page, "Try again")).toBeVisible();
  await expect(button(page, names.en.skip)).toBeDisabled();
  await button(page, names.en.write).click();
  await expect(editorScreen(page)).toBeVisible();
  await cancelEditor(page);
  await expect(button(page, names.en.write)).toBeFocused();
  failed.stop();
  await button(page, "Try again").click();
  await expect(dish(page, breakfast.name_en)).toBeVisible();
  await expect(button(page, names.en.skip)).toBeEnabled();
});

test("adds an incomplete selection without planning a week", async ({ page, api }) => {
  api.startEmptyHousehold();
  await page.goto("/");
  await button(page, names.en.next).click();
  await dish(page, breakfast.name_en).click();
  await button(page, names.en.continue).click();
  await button(page, names.en.skip).click();
  await dish(page, dinner.name_en).click();
  await expect(actionBar(page).getByRole("status")).toHaveText(names.en.goal(1));
  await button(page, "Add recipes").click();
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  expect(api.meals).toHaveLength(2);
  expect(api.calls("POST", "/menus")).toHaveLength(0);
});

test("retries a copy whose reply was lost without duplicating the recipe", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  api.settings.default_people_count = 4;
  api.override(
    "POST",
    "/cookbook/copies",
    () => {
      api.meals.push(structuredClone(breakfastCopy));
      api.cookbookCopies.set(breakfast.code, breakfastCopy.id);
      return "abort";
    },
    1,
  );
  await page.goto("/cookbook");
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.reload();
  await dish(page, breakfast.name_es).click();
  await button(page, "Agregar recetas").click();
  await button(page, names.es.retry).click();
  await expect(page).toHaveURL("/");
  expect(api.meals).toHaveLength(1);
  expect(api.calls("POST", "/cookbook/copies").map(({ body }) => body)).toEqual([
    { codes: [breakfast.code], locale: "es" },
    { codes: [breakfast.code], locale: "es" },
  ]);
});

test("keeps copied recipes when planning fails and lets Home plan the week", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  api.override("POST", "/menus", "abort", 1);
  await page.goto("/");
  await selectDay(page, "en");
  await button(page, names.en.plan).click();
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  expect(api.meals).toHaveLength(3);
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(1);
  await button(page, "Plan this week").click();
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  expect(api.menus).toHaveLength(1);
});

test("opens the cookbook from My Meals and adds without replanning a saved week", async ({
  page,
  api,
}) => {
  const original = api.menus[0].id;
  const [added] = cookbook();
  const copy = { ...api.meals[0], id: added.meal_id!, name: "Renamed recipe", archived_at: null };
  api.meals.push(copy);
  await page.goto("/meals");
  await page.getByRole("link", { name: "Choose from the cookbook" }).click();
  await expect(page).toHaveURL("/cookbook");
  await expect(page.getByRole("banner")).toBeVisible();
  const addedRow = page.getByRole("listitem").filter({ hasText: added.name_en });
  await expect(addedRow.getByText("Added", { exact: true })).toBeVisible();
  await expect(addedRow.getByRole("checkbox")).toBeDisabled();
  await expect(page.getByText("Oatmeal", { exact: true })).toHaveCount(0);
  await addedRow.getByRole("button", { name: `Preview ${added.name_en}` }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Add recipes")).toBeDisabled();
  await dish(page, lunch.name_en).click();
  await button(page, "Add recipes").click();
  await expect(page).toHaveURL("/");
  expect(api.menus.map(({ id }) => id)).toEqual([original]);
  expect(api.calls("POST", "/menus")).toHaveLength(0);
  const mealsRead = api.hold("GET", "/meals");
  await navigateTo(page, "My meals");
  await expect(page.getByRole("link", { name: lunch.name_en, exact: true })).toBeVisible();
  mealsRead.release();
  await page.getByRole("link", { name: "Choose from the cookbook" }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: lunch.name_en })
      .getByText("Added", { exact: true }),
  ).toBeVisible();
});

test("requires different recipes for different meal times in the existing library", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  api.meals = [{ ...api.meals[0], meal_types: ["breakfast", "dinner"], archived_at: null }];
  await page.goto("/cookbook");
  await dish(page, lunch.name_en).click();
  await expect(actionBar(page).getByRole("status")).toHaveText("1 recipe selected");
  await button(page, "Add recipes").click();
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  expect(api.calls("POST", "/menus")).toHaveLength(0);
});

test("plans this week from the standalone cookbook when only older menus exist", async ({
  page,
  api,
}) => {
  api.meals.length = 0;
  api.menus = [menuForWeek("2026-11-30", 92)];
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.goto("/");
  await expect(page).toHaveURL("/cookbook");
  for (const recipe of [breakfast, lunch, dinner]) await dish(page, recipe.name_es).click();
  const summary = actionBar(page).getByRole("status");
  await expect(summary).toBeVisible();
  await expect(summary).toHaveText(
    "3 recetas seleccionadas. Algunos platillos se repetirán esta semana.",
  );
  await button(page, names.es.plan).click();
  await expect(heading(page, names.es.ready)).toBeVisible();
  expect(api.menus).toHaveLength(2);
  expect(api.calls("POST", "/menus")[0].body).toEqual({ week_start: weekStart });
});

test("lists only the recipe written on the standalone cookbook, and plans with it", async ({
  page,
  api,
}) => {
  api.menus = [menuForWeek("2026-11-30", 92)];
  api.meals = [
    { ...structuredClone(breakfastCopy), name: "House eggs" },
    {
      ...structuredClone(breakfastCopy),
      id: "00000000-0000-4000-8000-000000000902",
      name: "Bean soup",
      meal_types: ["dinner"],
    },
  ];
  const library = api.hold("GET", "/meals");
  await page.goto("/cookbook");
  await library.reached;
  await expect(dish(page, lunch.name_en)).toBeVisible();
  library.release();
  // The count shows once the household's recipes have arrived.
  await expect(actionBar(page).getByRole("status")).toHaveText("0 recipes selected");

  await button(page, names.en.write).click();
  await saveNewRecipe(page, "Chilaquiles");
  await expect(page).toHaveURL("/cookbook");
  await expect(page.getByText("Added", { exact: true })).toHaveCount(1);
  await expect(dish(page, "Chilaquiles")).toBeChecked();
  await expect(dish(page, "House eggs")).toHaveCount(0);
  await expect(dish(page, "Bean soup")).toHaveCount(0);
  await button(page, names.en.plan).click();
  await expect(heading(page, names.en.ready)).toBeVisible();
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(0);
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
    { week_start: "2026-12-07" },
  ]);
});

async function fits(page: Page, ...targets: Locator[]) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  for (const target of targets) {
    await expect(target).toBeInViewport({ ratio: 1 });
    const box = (await target.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
}

function labelRects(target: Locator) {
  return target.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return Array.from(range.getClientRects(), ({ left, right, top, bottom }) => ({
      left,
      right,
      top,
      bottom,
    }));
  });
}

async function checkActionLayout(page: Page, ...actions: Locator[]) {
  await fits(page, ...actions);
  const width = page.viewportSize()!.width;
  const row = actionBar(page).locator('[data-slot="responsive-actions"]');
  const rowBox = (await row.boundingBox())!;
  for (const action of actions) {
    const box = (await action.boundingBox())!;
    const text = await labelRects(action);
    expect(text.length).toBeGreaterThan(0);
    if (width >= 360) expect(text).toHaveLength(1);
    for (const rect of text) {
      expect(rect.left).toBeGreaterThanOrEqual(box.x);
      expect(rect.right).toBeLessThanOrEqual(box.x + box.width);
      expect(rect.top).toBeGreaterThanOrEqual(box.y);
      expect(rect.bottom).toBeLessThanOrEqual(box.y + box.height);
    }
    if (width < 641) {
      const first = (await actions[0].boundingBox())!;
      expect(box.width).toBeCloseTo(first.width, 0);
      expect(box.y).toBeCloseTo(first.y, 0);
    }
  }
  if (width < 641) {
    const first = (await actions[0].boundingBox())!;
    const last = (await actions[actions.length - 1].boundingBox())!;
    expect(first.x).toBeCloseTo(rowBox.x, 0);
    expect(last.x + last.width).toBeCloseTo(rowBox.x + rowBox.width, 0);
  }
}

async function checkRecipeAction(page: Page, step: string, list: Locator, label: string) {
  const region = page.getByRole("region", { name: step });
  const actionsOutsideListAndFooter = region
    .getByRole("button")
    .and(page.locator(":not([role=list] *, [data-page-footer] *)"));
  await expect(actionsOutsideListAndFooter).toHaveText([label]);
  const writeRecipe = button(page, label);
  await page.evaluate(() => window.scrollTo(0, 0));
  const text = await labelRects(writeRecipe);
  expect(text).toHaveLength(1);
  const listBox = (await list.boundingBox())!;
  const barBox = (await actionBar(page).boundingBox())!;
  const hitBox = (await writeRecipe.boundingBox())!;
  expect(text[0].left).toBeCloseTo(listBox.x, 0);
  expect(text[0].right).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(text[0].bottom).toBeLessThanOrEqual(listBox.y);
  expect(text[0].top).toBeGreaterThanOrEqual(0);
  expect(text[0].bottom).toBeLessThanOrEqual(barBox.y);
  expect(hitBox.x + hitBox.width - Math.max(hitBox.x, 0)).toBeGreaterThanOrEqual(44);
  expect(hitBox.height).toBeGreaterThanOrEqual(44);
}

for (const locale of ["en", "es"] as const) {
  test(
    `lays out cookbook rows and action bars in ${locale}`,
    { tag: "@responsive" },
    async ({ page, api }, info) => {
      api.startEmptyHousehold();
      const labels = names[locale];
      const desktop = info.project.name === "desktop-chromium";
      const viewport = page.viewportSize()!;
      const widths = viewport.width === 390 ? [360, 390] : [viewport.width];
      const scheme = viewport.width === 320 ? "dark" : "light";
      const breakfastCount = api.cookbookRecipes.filter(({ meal_types }) =>
        meal_types.includes("breakfast"),
      ).length;
      for (let index = breakfastCount; index < 12; index += 1) {
        api.cookbookRecipes.push({
          ...breakfast,
          meal_id: null,
          code: `extra_breakfast_${index}`,
          name_en: `Mushroom and squash quesadillas ${index}`,
          name_es: `Quesadillas con champiñones y calabacitas ${index}`,
        });
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(
        ({ locale, scheme }) => {
          localStorage.setItem("comal.locale", locale);
          document.addEventListener("DOMContentLoaded", () => {
            document.documentElement.dataset.colorScheme = scheme;
          });
        },
        { locale, scheme },
      );
      await page.clock.setFixedTime(now);
      await page.goto("/");
      await expect(page.locator("html")).toHaveCSS("color-scheme", scheme);

      async function checkActions(...actions: Locator[]) {
        for (const width of widths) {
          if (page.viewportSize()!.width !== width)
            await page.setViewportSize({ ...viewport, width });
          await checkActionLayout(page, ...actions);
        }
      }

      await button(page, labels.next).click();

      const back = button(page, labels.back);
      const skip = button(page, labels.skip);
      const breakfastList = page.getByRole("list", { name: labels.groups[0] });
      const checks = breakfastList.getByRole("checkbox");
      await checkActions(back, skip);
      await checkRecipeAction(page, labels.breakfast, breakfastList, labels.write);
      const first = breakfastList.getByRole("listitem").first();
      await first.getByText(api.cookbookRecipes[0][`name_${locale}`], { exact: true }).click();
      await expect(checks.first()).toBeChecked();
      await checks.first().focus();
      await page.keyboard.press("Tab");
      const firstPreview = first.getByRole("button", { name: labels.preview });
      await expect(firstPreview).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(checks.nth(1)).toBeFocused();
      const continueWithOne = button(page, labels.continue);
      await fits(page, firstPreview, continueWithOne, back);
      await checkActions(back, continueWithOne);

      if (!desktop) {
        await firstPreview.click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await button(page, labels.close).click();
      }
      for (const check of (await checks.all()).slice(1)) await check.check();
      await checkActions(back, button(page, labels.continue.replace("1", "12")));
      for (const check of (await checks.all()).slice(1)) await check.uncheck();
      await continueWithOne.click();

      const lunchList = page.getByRole("list", { name: labels.groups[1] });
      await checkActions(back, skip);
      await checkRecipeAction(page, labels.lunch, lunchList, labels.write);
      await skip.click();
      const add = button(page, labels.add);
      await checkActions(back, add);
      await back.click();
      await dish(page, lunch[`name_${locale}`]).click();
      await continueWithOne.click();
      await dish(page, dinner[`name_${locale}`]).click();
      const progress = actionBar(page).getByRole("status");
      const plan = button(page, labels.plan);
      await expect(progress).toHaveText(labels.goal(1));
      await expect(progress).toBeInViewport({ ratio: 1 });
      await checkActions(back, plan);
      if (desktop) {
        const messageBox = (await progress.boundingBox())!;
        const planBox = (await plan.boundingBox())!;
        expect(messageBox.y + messageBox.height / 2).toBeCloseTo(planBox.y + planBox.height / 2, 0);
      }
      const copying = api.hold("POST", "/cookbook/copies");
      api.override("POST", "/cookbook/copies", "abort", 1);
      await plan.click();
      try {
        await copying.reached;
        await checkActions(back, button(page, labels.preparing));
      } finally {
        copying.release();
      }
      const retry = actionBar(page).getByRole("button", { name: labels.retry, exact: true });
      await checkActions(back, retry);
      await retry.click();
      await expect(heading(page, labels.ready)).toBeVisible();
      await checkActions(page.getByRole("link", { name: labels.list }));

      await page.goto("/cookbook");
      for (const group of labels.groups) {
        const rows = page.getByRole("list", { name: group }).getByRole("listitem");
        await expect(rows.first()).toBeAttached();
        const count = await rows.count();
        const top = (await rows.first().boundingBox())!;
        if (count > 1) {
          const second = (await rows.nth(1).boundingBox())!;
          if (desktop) {
            const right = (await rows.nth(Math.ceil(count / 2)).boundingBox())!;
            expect(right.x).toBeCloseTo(top.x + top.width, 0);
            expect(right.y).toBeCloseTo(top.y, 0);
          } else {
            expect(second.x).toBe(top.x);
            expect(second.y).toBeGreaterThan(top.y);
          }
        }
      }
      await page.getByRole("checkbox", { disabled: false }).first().check();
      await checkActions(add);
    },
  );
}

test("offers language and sign-out on the first step only", async ({ page, api }) => {
  api.startEmptyHousehold();
  api.override("DELETE", "/auth/session", "abort", 1);
  await page.goto("/");
  await expect(heading(page, names.en.people)).toBeFocused();
  await button(page, "Español").click();
  await expect(heading(page, names.es.people)).toBeVisible();
  await expect(button(page, "Español")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Cerrar sesión")).toBeVisible();
  await button(page, "English").click();
  await button(page, names.en.next).click();
  await expect(heading(page, names.en.breakfast)).toBeFocused();
  await expect(button(page, "Sign out")).toHaveCount(0);
  await expect(button(page, "Español")).toHaveCount(0);
  await button(page, names.en.back).click();
  await button(page, "Sign out").click();
  await expect(page.getByRole("alert")).toHaveText("We couldn't sign you out. Try again.");
  const ending = api.hold("DELETE", "/auth/session");
  await button(page, "Sign out").click();
  await ending.reached;
  await expect(button(page, "Signing out…")).toBeDisabled();
  await expect(button(page, names.en.next)).toBeDisabled();
  ending.release();
  await expect(button(page, "Sign in")).toBeVisible();
  expect(api.calls("DELETE", "/auth/session")).toHaveLength(2);
});

test(
  "fits the first step's links on one line and keeps its button in reach",
  { tag: "@responsive" },
  async ({ page, api }) => {
    api.startEmptyHousehold();
    await page.goto("/");
    const { width, height } = page.viewportSize()!;
    for (const [locale, signOutLabel] of [
      ["es", "Cerrar sesión"],
      ["en", "Sign out"],
    ] as const) {
      await button(page, locale === "es" ? "Español" : "English").click();
      const spanish = button(page, "Español");
      const signOut = button(page, signOutLabel);
      await fits(page, spanish, button(page, "English"), signOut, button(page, names[locale].next));
      expect(await labelRects(signOut)).toHaveLength(1);
      expect((await signOut.boundingBox())!.y).toBeCloseTo((await spanish.boundingBox())!.y, 0);
    }
    const next = button(page, names.en.next);
    const buttonBox = (await next.boundingBox())!;
    if (width < 641) {
      const bar = (await actionBar(page).boundingBox())!;
      expect(bar.y + bar.height).toBeCloseTo(height, 0);
    } else if (width > 900) {
      const number = (await page
        .getByRole("group", { name: names.en.people })
        .getByText(String(api.settings.default_people_count), { exact: true })
        .boundingBox())!;
      const gap = buttonBox.y - (number.y + number.height);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(64);
    }
  },
);

/** Starts an empty household's onboarding and stops at lunch, where a new recipe belongs. */
async function openLunchStep(page: Page) {
  await page.goto("/");
  await button(page, names.en.next).click();
  await button(page, names.en.skip).click();
  await expect(heading(page, names.en.lunch)).toBeFocused();
}

async function writeRecipe(page: Page, name: string) {
  await expect(page.getByRole("banner")).toHaveCount(0);
  await button(page, names.en.write).click();
  await expect(editorScreen(page)).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await saveNewRecipe(page, name);
}

test("returns to the step after writing a recipe, listed first as added and counted", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await openLunchStep(page);
  await dish(page, lunch.name_en).click();
  await writeRecipe(page, "Chilaquiles");

  await expect(editorScreen(page)).toHaveCount(0);
  await expect(heading(page, names.en.lunch)).toBeVisible();
  await expect(button(page, names.en.write)).toBeFocused();
  const first = page.getByRole("list", { name: "Lunch" }).getByRole("listitem").first();
  await expect(first).toContainText("Chilaquiles");
  await expect(first).toContainText("Added");
  await expect(dish(page, "Chilaquiles")).toBeChecked();
  await expect(dish(page, "Chilaquiles")).toBeDisabled();
  await expect(dish(page, lunch.name_en)).toBeChecked();
  await expect(actionBar(page).getByRole("status")).toHaveText(names.en.goal(2));
  await expect(button(page, "Continue with 2")).toBeEnabled();
  await page.goBack();
  await expect(heading(page, names.en.breakfast)).toBeFocused();
});

for (const leave of ["Done", "Back", "Cancel", "browser Back"]) {
  test(`returns to the step from a new recipe's warnings with ${leave}`, async ({ page, api }) => {
    api.startEmptyHousehold();
    api.mealWarnings = [{ code: "no_ingredients" }];
    await openLunchStep(page);
    await writeRecipe(page, "Chilaquiles");
    const warnings = page.getByRole("region", { name: "Recipe saved. A few things to check:" });
    await expect(warnings).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Edit meal" })).toBeFocused();

    if (leave === "browser Back") await page.goBack();
    else if (leave === "Done") await warnings.getByRole("button", { name: leave }).click();
    else await editorScreen(page).getByRole("button", { name: leave, exact: true }).first().click();
    await expect(editorScreen(page)).toHaveCount(0);
    await expect(heading(page, names.en.lunch)).toBeVisible();
    await expect(dish(page, "Chilaquiles")).toBeChecked();
    await page.goBack();
    await expect(heading(page, names.en.breakfast)).toBeFocused();
  });
}

test("starts a new recipe with the step's meal time, which alone is nothing to discard", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await page.goto("/");
  await button(page, names.en.next).click();
  await button(page, names.en.write).click();
  const editor = editorScreen(page);
  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await expect(button(page, "Breakfast")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Lunch")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  // Playwright dismisses a discard warning, which would keep the editor open.
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(heading(page, names.en.breakfast)).toBeVisible();

  await writeRecipe(page, "Chilaquiles");
  await expect(heading(page, names.en.breakfast)).toBeVisible();
  await expect(dish(page, "Chilaquiles")).toBeChecked();
});

test("plans the week from the household's own recipes without copying", async ({ page, api }) => {
  api.startEmptyHousehold();
  await page.clock.setFixedTime(now);
  await openLunchStep(page);
  // Another member saved a breakfast and a dinner meanwhile.
  api.meals.push(structuredClone(breakfastCopy), {
    ...structuredClone(breakfastCopy),
    id: "00000000-0000-4000-8000-000000000901",
    name: "Bean soup",
    meal_types: ["dinner"],
  });
  await writeRecipe(page, "Chilaquiles");
  await button(page, "Continue with 1").click();
  await expect(dish(page, "Bean soup")).toBeDisabled();
  await button(page, names.en.plan).click();
  await expect(heading(page, names.en.ready)).toBeFocused();
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(0);
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([{ week_start: weekStart }]);
});

test("goes to My menu when the household's own recipes cannot fill a day", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await openLunchStep(page);
  await writeRecipe(page, "Chilaquiles");
  await button(page, "Continue with 1").click();
  await button(page, "Go to my menu").click();
  await expect(heading(page, "This week has no menu yet")).toBeVisible();
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(0);
  expect(api.calls("POST", "/menus")).toHaveLength(0);
});

test("finishes on the week someone else planned meanwhile", async ({ page, api }) => {
  api.startEmptyHousehold();
  await page.clock.setFixedTime(now);
  await page.goto("/");
  await selectDay(page, "en");
  api.menus = [menuForWeek(weekStart, 92)];
  await button(page, names.en.plan).click();
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  await expect(heading(page, "This week")).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(1);
  expect(api.calls("POST", "/menus")).toHaveLength(0);
});
