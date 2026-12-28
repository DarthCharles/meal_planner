import type { Locator, Page } from "@playwright/test";

import type { Meal } from "@api/types";

import { cancelEditor, editorScreen, expect, navigateTo, test } from "./fixtures/app";
import { contracts, cookbook, menuForWeek } from "./fixtures/data";

const names = {
  en: {
    welcome: "A week of meals, already figured out",
    start: "Get started",
    breakfast: "What do you have for breakfast?",
    lunch: "What do you have for lunch?",
    dinner: "What do you have for dinner?",
    continue: "Continue with 1",
    back: "Back",
    write: "Write my own recipe",
    plan: "Add recipes and plan this week",
    ready: "Your week is ready",
    list: "View shopping list",
    goal: (count: number) => `${count} of 7 dishes`,
  },
  es: {
    welcome: "Tu semana de comidas, sin pensarla",
    start: "Empezar",
    breakfast: "¿Qué desayunan?",
    lunch: "¿Qué comen a mediodía?",
    dinner: "¿Qué cenan?",
    continue: "Seguir con 1",
    back: "Atrás",
    write: "Escribir una receta mía",
    plan: "Agregar recetas y planear esta semana",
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
  await button(page, labels.start).click();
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
    await expect(heading(page, labels.welcome)).toBeFocused();
    const people = api.settings.default_people_count + 1;
    await button(
      page,
      locale === "es" ? "Cocinar para una persona más" : "Cook for one more person",
    ).click();
    await expect.poll(() => api.settings.default_people_count).toBe(people);
    const start = button(page, labels.start);
    await expect(start).toBeEnabled();
    await start.press("Enter");
    await expect(heading(page, labels.breakfast)).toBeFocused();
    await expect(
      page.getByRole("status").filter({ hasText: locale === "es" ? "Paso 2 de 4" : "Step 2 of 4" }),
    ).toBeAttached();
    await expect(button(page, labels.continue.replace("1", "0"))).toBeDisabled();
    const selectionProgress = page.locator("footer").getByRole("status");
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
    await button(page, labels.continue).click();
    await expect(heading(page, labels.lunch)).toBeFocused();
    await page.goBack();
    await expect(heading(page, labels.breakfast)).toBeFocused();
    await expect(eggs).toBeChecked();
    await button(page, labels.back).click();
    await expect(heading(page, labels.welcome)).toBeFocused();

    await button(page, labels.start).click();
    await expect(eggs).toBeChecked();
    await button(page, labels.continue).click();
    await dish(page, lunch[`name_${locale}`]).click();
    await button(page, labels.continue).click();
    await expect(heading(page, labels.dinner)).toBeFocused();
    await dish(page, dinner[`name_${locale}`]).click();
    await expect(selectionProgress).toHaveText(labels.goal(1));
    await button(page, labels.plan).click();
    await expect(heading(page, labels.ready)).toBeFocused();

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
  await expect(row.getByRole("checkbox")).toHaveCount(0);
  await button(page, "Skip this meal time").click();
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
  await button(page, names.en.start).click();
  await dish(page, breakfast.name_en).click();
  await button(page, names.en.continue).click();
  await button(page, "Skip this meal time").click();
  await button(page, "Add recipes").click();
  await expect(button(page, "Try again")).toBeVisible();
  await changeDate(page, "2026-12-10T12:00:00Z");
  await button(page, names.en.back).click();
  await button(page, names.en.back).click();
  const row = page.getByRole("listitem").filter({ hasText: breakfast.name_en });
  await expect(row.getByText("Added", { exact: true })).toBeVisible();
  await button(page, "Skip this meal time").click();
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
  await expect(heading(page, "Nothing planned for this week.")).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("keeps the saved count and starts again at welcome on reload", async ({ page, api }) => {
  api.startEmptyHousehold();
  const people = api.settings.default_people_count + 1;
  await page.goto("/");
  const failure = api.override("PATCH", "/settings", "abort", 1);
  await button(page, "Cook for one more person").click();
  await button(page, "Try again").click();
  failure.stop();
  await expect.poll(() => api.settings.default_people_count).toBe(people);
  await button(page, names.en.start).click();
  await dish(page, breakfast.name_en).click();
  await page.reload();
  await expect(heading(page, names.en.welcome)).toBeFocused();
  await expect(page.getByRole("group", { name: "How many people eat at home?" })).toContainText(
    String(people),
  );
  await button(page, names.en.start).click();
  await expect(dish(page, breakfast.name_en)).not.toBeChecked();
});

test("drops the old preview when the household count changes and saves the scaled recipe", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  await page.goto("/");
  await button(page, names.en.start).click();
  const preview = button(page, `Preview ${breakfast.name_en}`);
  await preview.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("2 servings", { exact: true })).toBeVisible();
  await expect(dialog.getByText("4 pieces", { exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, names.en.back).click();
  await button(page, "Cook for one more person").click();

  const hold = api.hold("GET", "/cookbook");
  await button(page, names.en.start).click();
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
  await button(page, "Skip this meal time").click();
  await button(page, "Add recipes").click();
  await expect(heading(page, "Nothing planned for this week.")).toBeVisible();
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
  await button(page, names.en.start).click();
  await hold.reached;
  await expect(page.getByRole("status", { name: "Loading cookbook" })).toBeVisible();
  await expect(button(page, names.en.write)).toBeEnabled();
  hold.release();
  await expect(button(page, "Try again")).toBeVisible();
  await button(page, names.en.write).click();
  await expect(editorScreen(page)).toBeVisible();
  await cancelEditor(page);
  await expect(button(page, names.en.write)).toBeFocused();
  failed.stop();
  await button(page, "Try again").click();
  await expect(dish(page, breakfast.name_en)).toBeVisible();
});

test("adds an incomplete selection and names the missing meal time", async ({ page, api }) => {
  api.startEmptyHousehold();
  await page.goto("/");
  await button(page, names.en.start).click();
  await dish(page, breakfast.name_en).click();
  await button(page, names.en.continue).click();
  await button(page, "Skip this meal time").click();
  await dish(page, dinner.name_en).click();
  await expect(page.getByText(/Still needed: lunch/i)).toBeVisible();
  await button(page, "Add recipes").click();
  await expect(heading(page, "Nothing planned for this week.")).toBeVisible();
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
  await button(page, "Intentar de nuevo").click();
  await expect(page).toHaveURL("/");
  expect(api.meals).toHaveLength(1);
  expect(api.calls("POST", "/cookbook/copies").map(({ body }) => body)).toEqual([
    { codes: [breakfast.code], locale: "es" },
    { codes: [breakfast.code], locale: "es" },
  ]);
});

test("keeps copied recipes when planning fails and lets Home lead back to planning", async ({
  page,
  api,
}) => {
  api.startEmptyHousehold();
  api.override("POST", "/menus", "abort", 1);
  await page.goto("/");
  await selectDay(page, "en");
  await button(page, names.en.plan).click();
  await expect(heading(page, "Nothing planned for this week.")).toBeVisible();
  expect(api.meals).toHaveLength(3);
  expect(api.calls("POST", "/cookbook/copies")).toHaveLength(1);
  await page.getByRole("link", { name: "Browse saved menus" }).click();
  await button(page, "Plan this week").click();
  const planned = page.getByRole("region", { name: "This week", exact: true }).getByRole("link");
  await expect(planned).toBeVisible();
  await expect(planned).toHaveAttribute("href", `/menus/${api.menus[0].id}`);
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
  await page.getByRole("link", { name: "Cookbook" }).click();
  await expect(page).toHaveURL("/cookbook");
  const addedRow = page.getByRole("listitem").filter({ hasText: added.name_en });
  await expect(addedRow.getByText("Added", { exact: true })).toBeVisible();
  await expect(addedRow.getByRole("checkbox")).toHaveCount(0);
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
  await page.getByRole("link", { name: "Cookbook" }).click();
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
  await expect(page.getByText(/Still needed: breakfast and dinner/i)).toBeVisible();
  await button(page, "Add recipes").click();
  await expect(heading(page, "Nothing planned for this week.")).toBeVisible();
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
  const summary = page.locator("footer").getByRole("status");
  await expect(summary).toBeVisible();
  await expect(summary).toHaveText(
    "3 recetas seleccionadas. Algunos platillos se repetirán esta semana.",
  );
  await button(page, names.es.plan).click();
  await expect(heading(page, names.es.ready)).toBeVisible();
  expect(api.menus).toHaveLength(2);
  expect(api.calls("POST", "/menus")[0].body).toEqual({ week_start: weekStart });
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

test(
  "lays out cookbook rows and keeps the footer reachable",
  { tag: "@responsive" },
  async ({ page, api }, info) => {
    api.startEmptyHousehold();
    const desktop = info.project.name === "desktop-chromium";
    api.cookbookRecipes.push({
      ...api.cookbookRecipes[0],
      meal_id: null,
      code: "long_breakfast",
      name_es: "Quesadillas con champiñones y calabacitas",
    });
    const scheme = info.project.name === "mobile-chromium" ? "dark" : "light";
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((theme) => {
      localStorage.setItem("comal.locale", "es");
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.dataset.colorScheme = theme;
      });
    }, scheme);

    const labels = names.es;
    await page.goto("/");
    await expect(page.locator("html")).toHaveCSS("color-scheme", scheme);
    await button(page, labels.start).click();
    const breakfastList = page.getByRole("list", { name: "Desayuno" });
    const checks = breakfastList.getByRole("checkbox");
    const first = breakfastList.getByRole("listitem").first();
    await first.getByText(api.cookbookRecipes[0].name_es, { exact: true }).click();
    await expect(checks.first()).toBeChecked();
    await first.getByRole("checkbox").focus();
    await page.keyboard.press("Tab");
    const firstPreview = first.getByRole("button", { name: /^Ver receta de / });
    await expect(firstPreview).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(checks.nth(1)).toBeFocused();
    await fits(page, firstPreview, button(page, labels.continue), button(page, labels.back));

    if (!desktop) {
      await firstPreview.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    }

    await button(page, labels.continue).click();
    const lunches = api.cookbookRecipes.filter(({ meal_types }) => meal_types.includes("lunch"));
    for (const recipe of lunches) await dish(page, recipe.name_es).click();
    const continueFromLunch = button(page, labels.continue.replace("1", String(lunches.length)));
    await fits(page, continueFromLunch);
    await continueFromLunch.click();
    await dish(page, dinner.name_es).click();
    const selectionProgress = page.locator("footer").getByRole("status");
    const plan = button(page, labels.plan);
    await expect(selectionProgress).toHaveText(labels.goal(1));
    await expect(selectionProgress).toBeInViewport({ ratio: 1 });
    const writeRecipe = button(page, labels.write);
    const dinnerList = page.getByRole("list", { name: "Cena" });
    const viewport = page.viewportSize()!;
    const widths =
      info.project.name === "phone-chromium" ? [320, viewport.width] : [viewport.width];
    for (const width of widths) {
      if (page.viewportSize()!.width !== width) await page.setViewportSize({ ...viewport, width });
      await fits(page, plan, button(page, labels.back));
      const list = (await dinnerList.boundingBox())!;
      const { text, hitWidth, hitHeight } = await writeRecipe.evaluate((button) => {
        const range = document.createRange();
        range.selectNodeContents(button);
        const target = button.getBoundingClientRect();
        return {
          text: Array.from(range.getClientRects(), ({ left, right, top, bottom }) => ({
            left,
            right,
            top,
            bottom,
          })),
          hitWidth: Math.min(target.right, innerWidth) - Math.max(target.left, 0),
          hitHeight: Math.min(target.bottom, innerHeight) - Math.max(target.top, 0),
        };
      });
      expect(text).toHaveLength(1);
      expect(text[0].left).toBeCloseTo(list.x, 0);
      expect(text[0].right).toBeLessThanOrEqual(width);
      expect(text[0].top).toBeGreaterThanOrEqual(0);
      expect(text[0].bottom).toBeLessThanOrEqual(viewport.height);
      expect(hitWidth).toBeGreaterThanOrEqual(44);
      expect(hitHeight).toBeGreaterThanOrEqual(44);
    }
    if (desktop) {
      const messageBox = (await selectionProgress.boundingBox())!;
      const planBox = (await plan.boundingBox())!;
      expect(messageBox.y + messageBox.height / 2).toBeCloseTo(planBox.y + planBox.height / 2, 0);
    }

    await page.goto("/cookbook");
    for (const group of ["Desayuno", "Comida", "Cena"]) {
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
    await fits(page, button(page, "Agregar recetas"));
  },
);
