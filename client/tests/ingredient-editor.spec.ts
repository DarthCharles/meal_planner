import type { Locator, Page } from "@playwright/test";

import type { Ingredient } from "@api/types";

import { editorScreen, expect, type MockApi, test } from "./fixtures/app";
import { ingredientNamed, mealNamed } from "./fixtures/data";

/** A food of the shared list that the household neither uses nor has answered. */
function addFood(api: MockApi, name_en: string, name_es: string): Ingredient {
  const food: Ingredient = {
    ...ingredientNamed("Rice"),
    id: `0193a1f2-0000-7000-8000-${String(800 + api.ingredients.length).padStart(12, "0")}`,
    name_en,
    name_es,
    synonyms_en: [],
    synonyms_es: [],
    buying: { ...ingredientNamed("Garlic").buying },
  };
  api.ingredients.push(food);
  return food;
}

async function openSheet(page: Page, name: string, tab: "Buying" | "Recipes" = "Buying") {
  const { id } = ingredientNamed(name);
  await page.goto(`/ingredients?ingredient=${id}`);
  const sheet = page.getByRole("dialog", { name, exact: true });
  if (tab === "Buying") await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  return sheet;
}

async function choose(sheet: Locator, page: Page, field: string, option: string) {
  await sheet.getByRole("combobox", { name: field, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const answer = (sheet: Locator, name: string) => sheet.getByRole("radio", { name, exact: true });
const save = (sheet: Locator) => sheet.getByRole("button", { name: "Save", exact: true });
const saves = (api: MockApi, name: string) =>
  api.calls("PUT", `/ingredients/${ingredientNamed(name).id}/buying`).map(({ body }) => body);
const unanswered = {
  buy_by: null,
  package_name: null,
  package_size: null,
  package_size_unit: null,
  brand: null,
  grams_per_cup: null,
  grams_per_piece: null,
  omit_from_shopping_list: false,
};

test("lists the household's ingredients and searches every food", async ({ page, api }) => {
  addFood(api, "Brown rice", "Arroz integral");
  await page.goto("/ingredients");
  const catalog = page.getByRole("region", { name: "Your ingredients" });
  await expect(
    catalog.getByRole("link", { name: "Rice", exact: true }),
  ).toHaveAccessibleDescription("1 kg bag 1 recipe");
  await expect(
    catalog.getByRole("link", { name: "Garlic", exact: true }),
  ).toHaveAccessibleDescription("1 recipe");
  await expect(catalog.getByRole("link", { name: "Brown rice" })).toHaveCount(0);

  const search = page.getByRole("searchbox", { name: "Search ingredients" });
  await search.fill("rice");
  const kitchen = catalog.getByRole("group", { name: "In your kitchen" });
  const more = catalog.getByRole("group", { name: "More foods" });
  await expect(kitchen.getByRole("link")).toHaveText([/^Rice1 kg bag/]);
  await expect(more.getByRole("link", { name: "Brown rice", exact: true })).toBeVisible();
  // "Rice" is a food already, so it cannot be added again.
  await expect(page.getByRole("button", { name: /as your own$/ })).toHaveCount(0);

  await search.fill("arroz int");
  await expect(more.getByRole("link")).toHaveAccessibleName("Brown rice");
  await expect(more.getByRole("link")).toHaveAccessibleDescription("In Spanish: Arroz integral");
});

test("shows only twenty foods the household does not use", async ({ page, api }) => {
  for (let index = 1; index <= 25; index++) {
    addFood(api, `Bean ${index}`, `Frijol ${index}`);
  }
  await page.goto("/ingredients");
  await page.getByRole("searchbox", { name: "Search ingredients" }).fill("bean");
  const more = page.getByRole("group", { name: "More foods" });
  await expect(more.getByRole("link")).toHaveCount(20);
  // The heading counts every match, not only those shown.
  await expect(more.getByText("25", { exact: true })).toBeVisible();
  await expect(page.getByText("Type more letters to see other foods.")).toBeVisible();
});

test("adds what was searched as the household's own and opens it", async ({ page, api }) => {
  await page.goto("/ingredients");
  await page.getByRole("searchbox", { name: "Search ingredients" }).fill("Mole de casa");
  await page.getByRole("button", { name: "Add “Mole de casa” as your own" }).click();
  const editor = editorScreen(page);
  await expect(editor.getByLabel("Ingredient name", { exact: true })).toHaveValue("Mole de casa");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();

  await expect(page.getByRole("dialog", { name: "Mole de casa", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/ingredients\?ingredient=/);
  expect(api.calls("POST", "/ingredients").map(({ body }) => body)).toEqual([
    { name: "Mole de casa", shopping_category: "uncategorized" },
  ]);
});

test("saves each way of buying, keeping the package when left off the list", async ({
  page,
  api,
}) => {
  const sheet = await openSheet(page, "Garlic");
  for (const name of ["By the piece", "By weight", "In a package", "I don’t put it on the list"]) {
    await expect(answer(sheet, name)).not.toBeChecked();
  }
  await expect(save(sheet)).toBeDisabled();
  await expect(sheet.getByLabel("Brand")).toHaveCount(0);

  // The card answers to a click anywhere on it, its padding included.
  const card = sheet.getByRole("radiogroup").locator("> div").first();
  await card.click({ position: { x: 4, y: 4 } });
  await expect(answer(sheet, "By the piece")).toBeChecked();
  await save(sheet).click();
  await expect(sheet.getByRole("status")).toHaveText("Saved. Your shopping lists will use this.");
  await expect(answer(sheet, "By the piece")).toBeChecked();

  await answer(sheet, "By weight").check();
  await sheet.getByLabel("Brand").fill(" La Huerta ");
  await save(sheet).click();
  await expect(sheet.getByRole("status")).toBeVisible();

  await answer(sheet, "In a package").check();
  await choose(sheet, page, "Package", "Jar");
  await sheet.getByLabel("Holds").fill("250");
  await choose(sheet, page, "Unit", "g");
  await save(sheet).click();
  await expect(sheet.getByRole("status")).toBeVisible();

  await answer(sheet, "I don’t put it on the list").check();
  await expect(sheet.getByLabel("Brand")).toHaveCount(0);
  await save(sheet).click();
  await expect(sheet.getByRole("status")).toBeVisible();

  const jar = { package_name: "jar", package_size: "250", package_size_unit: "g" };
  expect(saves(api, "Garlic")).toEqual([
    { ...unanswered, buy_by: "piece" },
    { ...unanswered, buy_by: "weight", brand: "La Huerta" },
    { ...unanswered, ...jar, buy_by: "package", brand: "La Huerta" },
    {
      ...unanswered,
      ...jar,
      buy_by: "package",
      brand: "La Huerta",
      omit_from_shopping_list: true,
    },
  ]);
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toHaveCount(0);
});

test("requires the package's contents and shows the API's refusals by their fields", async ({
  page,
  api,
}) => {
  const sheet = await openSheet(page, "Garlic");
  await answer(sheet, "In a package").check();
  await save(sheet).click();
  await expect(sheet.getByText("Choose the package you buy it in.")).toBeVisible();
  await expect(sheet.getByText("Enter how much one holds.")).toBeVisible();
  await expect(sheet.getByText("Choose the unit.")).toBeVisible();
  await choose(sheet, page, "Package", "Can");
  await sheet.getByLabel("Holds").fill("a lot");
  await choose(sheet, page, "Unit", "ml");
  await save(sheet).click();
  await expect(sheet.getByText(/^Enter a positive number/)).toBeVisible();
  expect(saves(api, "Garlic")).toEqual([]);

  api.override("PUT", /\/buying$/, {
    status: 422,
    body: {
      error: {
        code: "validation_failed",
        fields: { grams_per_piece: [{ code: "less_than_or_equal_to", count: 1000000 }] },
      },
    },
  });
  await sheet.getByLabel("Holds").fill("300");
  await save(sheet).click();
  // The refusal opens the section and the field it names, and only that field.
  const piece = sheet.getByLabel("Grams in one piece");
  await expect(piece).toBeFocused();
  await expect(sheet.getByLabel("Grams in one cup")).toHaveCount(0);
  await expect(piece).toHaveAccessibleDescription(/or less/);
});

test("states typical weights and changes one only on request", async ({ page, api }) => {
  const sheet = await openSheet(page, "Rice");
  const line = (text: string) => sheet.getByText(text, { exact: true });
  const change = sheet.getByRole("button", { name: "Change cup weight" });
  const cup = sheet.getByLabel("Grams in one cup");
  await expect(change).toBeHidden();
  await sheet.getByRole("button", { name: "Typical weights" }).click();
  await expect(line("One cup weighs 185 g")).toBeVisible();
  await expect(line("We don’t know what one piece weighs; we count 100 g")).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: /^Grams/ })).toHaveCount(0);

  await change.focus();
  await page.keyboard.press("Enter");
  await expect(cup).toBeFocused();
  await expect(cup).toHaveValue("");
  await expect(cup).toHaveAttribute("placeholder", "185");
  await expect(cup).toHaveAccessibleDescription("Leave it empty to use 185 g.");

  await cup.fill("a lot");
  await save(sheet).click();
  await expect(cup).toBeFocused();
  await expect(cup).toHaveAccessibleDescription(/Enter a positive number/);

  // The open draft stays through a tab change.
  await cup.fill("200");
  await sheet.getByRole("tab", { name: "Recipes 1", exact: true }).click();
  await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  await expect(cup).toHaveValue("200");
  await save(sheet).click();
  await expect(line("One cup weighs 200 g, set by you")).toBeVisible();
  await expect(cup).toHaveCount(0);

  await change.click();
  await expect(cup).toHaveValue("200");
  await cup.fill("");
  await save(sheet).click();
  await expect(line("One cup weighs 185 g")).toBeVisible();
  expect(saves(api, "Rice")).toEqual([
    { ...ingredientNamed("Rice").buying, grams_per_cup: "200" },
    { ...ingredientNamed("Rice").buying, grams_per_cup: null },
  ]);
});

test("saves a typed weight without answering how it is bought", async ({ page, api }) => {
  const sheet = await openSheet(page, "Garlic");
  await expect(save(sheet)).toBeDisabled();
  await sheet.getByRole("button", { name: "Typical weights" }).click();
  await sheet.getByRole("button", { name: "Change piece weight" }).click();
  await sheet.getByLabel("Grams in one piece").fill("5");
  await save(sheet).click();
  await expect(sheet.getByRole("status")).toBeVisible();
  await expect(save(sheet)).toBeFocused();
  await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);
  expect(saves(api, "Garlic")).toEqual([{ ...unanswered, grams_per_piece: "5" }]);
});

test("asks before Edit ingredient or a reload drops the draft", async ({ page, api }) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  const sheet = await openSheet(page, own.name_en);
  await answer(sheet, "By weight").check();
  const edit = sheet.getByRole("button", { name: "Edit ingredient", exact: true });

  const asked: string[] = [];
  let accept = false;
  page.on("dialog", (dialog) => {
    asked.push(dialog.type());
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  await edit.click();
  await expect.poll(() => asked).toEqual(["confirm"]);
  await expect(answer(sheet, "By weight")).toBeChecked();
  await page.evaluate(() => location.reload());
  await expect.poll(() => asked).toEqual(["confirm", "beforeunload"]);
  await expect(answer(sheet, "By weight")).toBeChecked();

  accept = true;
  await edit.click();
  await expect(page).toHaveURL(`/ingredients/${own.id}/edit`);
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Edit ingredient" })).toBeFocused();
  expect(api.calls("PUT", /\/buying$/)).toEqual([]);
});

test("asks before a swipe closes the drawer with a draft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const sheet = await openSheet(page, "Garlic");
  await answer(sheet, "By weight").check();
  let asked = 0;
  page.on("dialog", (dialog) => {
    asked += 1;
    void dialog.dismiss();
  });
  const handle = (await sheet.locator('[data-slot="drawer-handle"]').boundingBox())!;
  const x = handle.x + handle.width / 2;
  await page.mouse.move(x, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, handle.y + 300, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => asked).toBe(1);
  await expect(answer(sheet, "By weight")).toBeChecked();
});

test("keeps the tab, draft, and focus when the language or a name changes", async ({
  page,
  api,
}) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  await openSheet(page, own.name_en);
  const sheet = page.getByRole("dialog");
  await answer(sheet, "By weight").check();
  await answer(sheet, "By weight").focus();

  // As when the language is changed in another tab.
  await page.evaluate(() => {
    localStorage.setItem("comal.locale", "es");
    dispatchEvent(new StorageEvent("storage", { key: "comal.locale", storageArea: localStorage }));
  });
  await expect(answer(sheet, "Por peso")).toBeChecked();
  await expect(answer(sheet, "Por peso")).toBeFocused();

  // As when another member renames it and the list is read again.
  const entry = api.ingredients.find(({ id }) => id === own.id)!;
  entry.name_es = entry.name_en = "Salsa nueva";
  await page.evaluate(() => dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("dialog", { name: "Salsa nueva", exact: true })).toBeVisible();
  await expect(answer(sheet, "Por peso")).toBeChecked();
  await expect(answer(sheet, "Por peso")).toBeFocused();
});

test("shows a refused or failed save without scrolling on a phone", async ({
  page,
  api,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const sheet = await openSheet(page, "Canned tuna in water");
  await answer(sheet, "By weight").check();
  await save(sheet).click();
  const alert = sheet.getByRole("alert");
  await expect(alert).toContainText("Some recipes measure it in packages");
  await expect(alert).toBeInViewport({ ratio: 1 });
  const recipe = sheet.getByRole("link", { name: mealNamed("Tuna salad").name, exact: true });
  await expect(recipe).toBeInViewport({ ratio: 1 });
  await expect(alert.locator("..")).toBeFocused();

  // Offline, the save fails at once and is not kept to be sent later.
  api.unavailable = true;
  await context.setOffline(true);
  await save(sheet).click();
  await expect(alert).toHaveText("Could not connect. Please try again.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(answer(sheet, "By weight")).toBeChecked();
  const sent = saves(api, "Canned tuna in water").length;
  page.on("dialog", (dialog) => void dialog.accept());
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  api.unavailable = false;
  await context.setOffline(false);
  await page.getByRole("link", { name: "Rice", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Rice", exact: true })).toBeVisible();
  expect(saves(api, "Canned tuna in water")).toHaveLength(sent);
});

test("never drops unsaved changes without asking", async ({ page, api }) => {
  await page.goto("/ingredients");
  await page.getByRole("link", { name: "Garlic", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Garlic", exact: true });
  await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  await answer(sheet, "By weight").check();

  await sheet.getByRole("tab", { name: "Recipes 1", exact: true }).click();
  await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  await expect(answer(sheet, "By weight")).toBeChecked();

  const asked: string[] = [];
  let accept = false;
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(() => asked.length).toBe(1);
  await page.keyboard.press("Escape");
  await expect.poll(() => asked.length).toBe(2);
  // A refused Back never loads another page, so `page.goBack` would wait for one.
  await page.evaluate(() => history.back());
  await expect.poll(() => asked.length).toBe(3);
  // The router then returns to the sheet's entry in history.
  await expect(page).toHaveURL(/ingredient=/);
  await sheet.getByRole("tab", { name: "Recipes 1", exact: true }).click();
  await sheet.getByRole("tabpanel", { name: "Recipes 1" }).getByRole("button").first().click();
  await expect.poll(() => asked.length).toBe(4);
  await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  await expect(answer(sheet, "By weight")).toBeChecked();
  expect(new Set(asked)).toEqual(new Set(["Discard your unsaved changes?"]));

  accept = true;
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL("/ingredients");
  expect(saves(api, "Garlic")).toEqual([]);
});

test("its address opens the sheet of a food the household has never used", async ({
  page,
  api,
}) => {
  const food = addFood(api, "Brown rice", "Arroz integral");
  await page.goto(`/ingredients?ingredient=${food.id}`);
  const sheet = page.getByRole("dialog", { name: "Brown rice", exact: true });
  await expect(sheet.getByText("Not used in any meals yet.")).toBeVisible();
  await sheet.getByRole("tab", { name: "Buying", exact: true }).click();
  await expect(sheet.getByRole("radio")).toHaveCount(4);
  await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("a listed food has no name or section to edit", async ({ page }) => {
  const rice = ingredientNamed("Rice");
  await page.goto(`/ingredients/${rice.id}/edit`);
  await expect(page).toHaveURL(`/ingredients?ingredient=${rice.id}`);
  const sheet = page.getByRole("dialog", { name: "Rice", exact: true });
  await expect(sheet.getByRole("tab", { name: "Buying" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Edit ingredient" })).toHaveCount(0);
});

test("renames and moves the household's own ingredient from its sheet", async ({ page, api }) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  const sheet = await openSheet(page, own.name_en, "Recipes");
  await sheet.getByRole("button", { name: "Edit ingredient", exact: true }).click();
  const editor = editorScreen(page);
  const name = editor.getByLabel("Ingredient name", { exact: true });
  await name.fill("Rice");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(name).toHaveAccessibleDescription(/We already have Rice\. Use that one\./);

  await name.fill("Salsa roja");
  await choose(editor, page, "Shopping category", "Frozen foods");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Ingredient saved.");
  expect(api.calls("PATCH", `/ingredients/${own.id}`).at(-1)!.body).toEqual({
    name: "Salsa roja",
    shopping_category: "frozen",
  });
});

test("names the recipes that keep an ingredient from being deleted", async ({ page, api }) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  await page.goto(`/ingredients/${own.id}/edit`);
  const editor = editorScreen(page);
  await expect(editor.getByRole("button", { name: "Delete ingredient" })).toHaveCount(0);
  await expect(editor.getByRole("link", { name: own.meals[0].name, exact: true })).toBeVisible();

  const free = {
    ...own,
    id: "0193a1f2-0000-7000-8000-000000000702",
    meals: [] as Ingredient["meals"],
  };
  free.name_es = free.name_en = "Mole";
  api.ingredients.push(free);
  await page.goto(`/ingredients/${free.id}/edit`);
  // A recipe came to use it after this screen read it.
  const remove = editor.getByRole("button", { name: "Delete ingredient", exact: true });
  await expect(remove).toBeVisible();
  const oatmeal = api.meals.find(({ id }) => id === mealNamed("Oatmeal").id)!;
  oatmeal.ingredients.push({ ...oatmeal.ingredients[0], id: "new-row", ingredient_id: free.id });
  await remove.click();
  await expect(editor.getByRole("alert")).toContainText("it can’t be deleted");
  await expect(editor.getByRole("link", { name: "Oatmeal", exact: true })).toBeVisible();
});

test("leaves the address of an ingredient deleted from a followed link", async ({ page, api }) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  const free = { ...own, id: "0193a1f2-0000-7000-8000-000000000703", meals: [] };
  free.name_es = free.name_en = "Adobo";
  api.ingredients.push(free);
  await page.goto(`/ingredients?ingredient=${free.id}`);
  await page.getByRole("button", { name: "Edit ingredient", exact: true }).click();
  await editorScreen(page).getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test(
  "keeps rows and package fields tidy at any width",
  { tag: "@responsive" },
  async ({ page, api }) => {
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    const rice = api.ingredients.find(({ id }) => id === ingredientNamed("Rice").id)!;
    rice.name_es = "Arroz integral de grano largo precocido";
    Object.assign(rice.buying, { package_name: "bottle", package_size: "500" });
    rice.buying.package_size_unit = "ml";
    await page.goto("/ingredients");
    const row = page.getByRole("link", { name: rice.name_es, exact: true });
    const summary = (await row.getByText("Botella de 500 ml").boundingBox())!;
    const count = (await row.getByText("1 receta").boundingBox())!;
    if (Math.abs(summary.y - count.y) < 2) {
      expect(count.x - (summary.x + summary.width)).toBeGreaterThanOrEqual(12);
    } else {
      expect(count.y).toBeGreaterThanOrEqual(summary.y + summary.height - 1);
    }
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      )
      .toBe(0);

    await row.click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("tab", { name: "Compra" }).click();
    const size = (await sheet.getByLabel("Contiene").boundingBox())!;
    for (const name of ["Envase", "Unidad"]) {
      const select = (await sheet.getByRole("combobox", { name }).boundingBox())!;
      expect(select.height).toBeCloseTo(size.height, 0);
    }
  },
);

test("deletes an unused ingredient of the household", async ({ page, api }) => {
  const own = ingredientNamed("Salsa verde de la abuela");
  const free = { ...own, id: "0193a1f2-0000-7000-8000-000000000702", meals: [] };
  free.name_es = free.name_en = "Mole";
  api.ingredients.push(free);
  await page.goto(`/ingredients/${free.id}/edit`);
  await editorScreen(page).getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(page.getByRole("link", { name: "Mole", exact: true })).toHaveCount(0);
  expect(api.calls("DELETE", `/ingredients/${free.id}`)).toHaveLength(1);
});

test("returns from a recipe to the ingredient and then to the list", async ({ page }) => {
  await page.goto("/ingredients");
  const onion = page.getByRole("link", { name: "Onion", exact: true });
  await onion.click();
  const sheet = page.getByRole("dialog", { name: "Onion", exact: true });
  const recipes = sheet.getByRole("tab", { name: "Recipes 1", exact: true });
  await expect(recipes).toHaveAttribute("aria-selected", "true");
  const recipe = sheet.getByRole("tabpanel", { name: "Recipes 1" }).getByRole("button").first();
  const name = (await recipe.getAttribute("aria-label"))!;
  await recipe.click();
  const preview = page.getByRole("dialog", { name, exact: true });
  await preview.getByRole("button", { name: "Back to meals", exact: true }).click();
  await expect(recipes).toHaveAttribute("aria-selected", "true");
  await expect(recipe).toBeFocused();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(onion).toBeFocused();
});

test(
  "keeps Save in reach over the longest form, with the keyboard up",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    const rice = ingredientNamed("Rice");
    await page.goto(`/ingredients?ingredient=${rice.id}`);
    const sheet = page.getByRole("dialog", { name: rice.name_es, exact: true });
    await sheet.getByRole("tab", { name: "Compra", exact: false }).click();
    await sheet.getByRole("button", { name: "Pesos típicos" }).click();
    const button = sheet.getByRole("button", { name: "Guardar", exact: true });
    const last = sheet.getByLabel("Gramos en una pieza");

    // The height left above an on-screen keyboard.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 });
    await expect(button).toBeInViewport({ ratio: 1 });
    await sheet.getByRole("button", { name: "Cambiar el peso de una pieza" }).click();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(button).toBeInViewport({ ratio: 1 });
    const field = (await last.boundingBox())!;
    expect(field.y + field.height).toBeLessThanOrEqual((await button.boundingBox())!.y);
    await sheet.getByRole("radio", { name: "Por pieza" }).focus();
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      )
      .toBe(0);
  },
);
