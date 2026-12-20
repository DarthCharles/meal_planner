import type { Locator, Page } from "@playwright/test";

import { editorScreen, expect, test } from "./fixtures/app";
import { contracts, ingredientNamed, mealNamed } from "./fixtures/data";

async function selectUnit(editor: Locator, page: Page, label: string, index = 0) {
  await editor.getByRole("combobox", { name: "Unit", exact: true }).nth(index).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

async function addRow(
  editor: Locator,
  page: Page,
  row: { name: string; quantity: string; unit: string; note?: string; pick?: boolean },
) {
  // After "Add and continue", the next row is already open.
  const add = editor.getByRole("button", { name: "Add ingredient", exact: true });
  if (await add.isVisible()) await add.click();
  const name = editor.getByRole("combobox", { name: "Ingredient name" }).last();
  await name.fill(row.name);
  if (row.pick) await editor.getByRole("option", { name: row.name, exact: true }).click();
  await editor.getByLabel("Quantity", { exact: true }).last().fill(row.quantity);
  const units = editor.getByRole("combobox", { name: "Unit", exact: true });
  await selectUnit(editor, page, row.unit, (await units.count()) - 1);
  if (row.note) {
    await editor.getByRole("button", { name: "Ingredient details", exact: true }).last().click();
    await editor.getByLabel("Preparation note", { exact: true }).last().fill(row.note);
  }
  await editor.getByRole("button", { name: "Add and continue", exact: true }).click();
}

async function newMeal(page: Page) {
  await page.goto("/meals/new");
  const editor = editorScreen(page);
  await editor.getByLabel("Meal name", { exact: true }).fill("Tacos de papa");
  await editor.getByLabel("Servings", { exact: true }).fill("2");
  await editor.getByRole("button", { name: "Lunch", exact: true }).click();
  return editor;
}

test("creates a recipe with a catalog ingredient and a new one", async ({ page, api }) => {
  const editor = await newMeal(page);
  await editor.getByLabel(/^Instructions/).fill("Fry and fold.");
  await addRow(editor, page, { name: "Milk", quantity: "½", unit: "cups", pick: true });
  await addRow(editor, page, { name: "Epazote", quantity: "2", unit: "g", note: "fresh" });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL("/meals");
  await expect(page.getByRole("link", { name: "Tacos de papa", exact: true })).toBeVisible();
  expect(api.calls("POST", "/meals").map((request) => request.body)).toEqual([
    {
      name: "Tacos de papa",
      instructions: "Fry and fold.",
      servings: 2,
      recipe_url: null,
      meal_types: ["lunch"],
      preferred_days: [],
      ingredients: [
        { ingredient_id: ingredientNamed("Milk").id, quantity: "½", unit: "cup", note: null },
        { name: "Epazote", quantity: "2", unit: "g", note: "fresh" },
      ],
    },
  ]);
});

test("shows the API's field errors beside their fields and keeps the draft", async ({
  page,
  api,
}) => {
  api.override("POST", "/meals", contracts.meals.invalid.response, 1);
  const editor = await newMeal(page);
  await addRow(editor, page, { name: "Epazote", quantity: "2", unit: "g" });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(editor.getByText("Some fields need attention.", { exact: true })).toBeVisible();
  await expect(
    editor.getByText("Enter a whole number from 1 to 100.", { exact: true }),
  ).toBeVisible();
  await expect(editor.getByRole("button", { name: "Edit Epazote" })).toContainText(
    "Check this ingredient",
  );
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveValue("Tacos de papa");

  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL("/meals");
  expect(api.calls("POST", "/meals")).toHaveLength(2);
});

test("lists save warnings on the saved recipe and links to the ingredient", async ({
  page,
  api,
}) => {
  api.mealWarnings = [
    { code: "unlikely_amount", row: 0 },
    { code: "similar_ingredient_created", row: 0, ingredient_ids: [ingredientNamed("Onion").id] },
  ];
  const editor = await newMeal(page);
  await addRow(editor, page, { name: "Onion red", quantity: "80", unit: "pieces" });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();

  const warnings = page.getByRole("region", { name: "Recipe saved. A few things to check:" });
  await expect(warnings.getByRole("listitem")).toHaveText([
    "Check the amount of Onion red; it is unusually large or small.",
    /^Onion red was added as a new ingredient, but it looks like Onion\. If they are the same, merge them\. Edit Onion red$/,
  ]);
  await expect(page).toHaveURL(/\/meals\/[0-9a-f-]{36}\/edit$/);
  await expect(editor.getByRole("button", { name: "Update meal", exact: true })).toBeVisible();
  await warnings.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL("/meals");
});

test("measures in packages only an ingredient with a package size", async ({ page, api }) => {
  const meal = mealNamed("Tuna salad");
  await page.goto(`/meals/${meal.id}/edit`);
  const editor = editorScreen(page);
  await editor.getByRole("button", { name: "Edit Tuna can", exact: true }).click();
  await expect(editor.getByText("One can holds 140 g.", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await editor.getByRole("button", { name: "Edit Mayonnaise", exact: true }).click();
  await expect(editor.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("⅓");
  await editor.getByRole("button", { name: "Done", exact: true }).click();

  await editor.getByRole("button", { name: "Edit Onion", exact: true }).click();
  await selectUnit(editor, page, "packages");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    editor.getByText(
      "This ingredient has no package size. Choose another unit, or set its package size first.",
    ),
  ).toBeVisible();
  await selectUnit(editor, page, "pieces");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await editor.getByRole("button", { name: "Update meal", exact: true }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  const [request] = api.calls("PUT", `/meals/${meal.id}`);
  expect((request.body as { ingredients: unknown[] }).ingredients).toEqual([
    {
      ingredient_id: ingredientNamed("Tuna can").id,
      quantity: "1",
      unit: "package",
      note: "drained",
    },
    { ingredient_id: ingredientNamed("Mayonnaise").id, quantity: "⅓", unit: "cup", note: null },
    {
      ingredient_id: ingredientNamed("Onion").id,
      quantity: "½",
      unit: "piece",
      note: meal.ingredients[2].note,
    },
  ]);
});

test("a linked preview shows amounts and notes while its detail request is pending", async ({
  page,
  api,
}) => {
  const meal = mealNamed("Tuna salad");
  const request = api.hold("GET", `/meals/${meal.id}`);
  await page.goto(`/meals?meal=${meal.id}`);
  const preview = page.getByRole("dialog");
  await request.reached;
  try {
    await expect(preview.getByText("Mix and serve cold.")).toBeVisible();
    await expect(preview.getByRole("listitem")).toHaveText([
      /^1 can · Tuna can\s*drained$/,
      "⅓ cup · Mayonnaise",
      "½ piece · Onion",
    ]);
  } finally {
    request.release();
  }
  await expect(preview).toHaveAccessibleName(meal.name);
});

test("a menu preview shows its snapshot, and editing refreshes even cached detail", async ({
  page,
  api,
}) => {
  const meal = api.meals.find(({ name }) => name === "Tuna salad")!;
  const path = `/meals/${meal.id}`;
  const previewRequest = api.hold("GET", path);
  await page.goto("/");
  await page
    .getByRole("region", { name: "Today", exact: true })
    .getByRole("button", { name: /Tuna salad/ })
    .click();
  const preview = page.getByRole("dialog", { name: meal.name, exact: true });
  await previewRequest.reached;
  try {
    await expect(preview.getByText("Mix and serve cold.")).toBeVisible();
    meal.instructions = "Serve over greens.";
  } finally {
    previewRequest.release();
  }
  await expect(preview.getByText("Serve over greens.")).toBeVisible();

  const editorRequest = api.hold("GET", path);
  const failure = api.override("GET", path, {
    status: 503,
    body: { error: { code: "database_busy" } },
  });
  const editor = editorScreen(page);
  try {
    await preview.getByRole("button", { name: "Edit meal", exact: true }).click();
    await expect(editor.getByText("Loading editor…", { exact: true })).toBeVisible();
    await expect(editor.getByLabel(/^Instructions/)).toHaveCount(0);
    await editorRequest.reached;
  } finally {
    editorRequest.release();
  }
  await expect(editor.getByText("The server is busy. Try again in a moment.")).toBeVisible();
  await expect(editor.getByLabel(/^Instructions/)).toHaveCount(0);
  failure.stop();
  meal.instructions = "Serve over greens with a squeeze of lime.";
  await editor.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(editor.getByLabel(/^Instructions/)).toHaveValue(meal.instructions);
});

test("falls back to example options when the recipe options cannot load", async ({ page, api }) => {
  api.override("GET", "/units", { status: 503, body: { error: { code: "database_busy" } } });
  await page.goto("/meals/new");
  await expect(
    page.getByText("We couldn’t load your saved data. Showing examples for now."),
  ).toBeVisible();
  await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toBeVisible();
});

test(
  "keeps the recipe footer and the last focused field reachable on a narrow phone",
  {
    tag: "@responsive",
  },
  async ({ page }) => {
    test.skip(page.viewportSize()?.width !== 320, "This fit check uses the 320px layout.");
    await page.setViewportSize({ width: 320, height: 620 });
    const editor = await newMeal(page);
    const bar = editor.locator('[data-slot="action-bar"]');
    const save = editor.getByRole("button", { name: "Save meal", exact: true });
    const lastField = editor.getByRole("button", { name: "Sunday", exact: true });
    const boxes = async () => {
      const [last, dock] = await Promise.all([lastField.boundingBox(), bar.boundingBox()]);
      return { last: last!, dock: dock! };
    };

    await expect(save).toBeInViewport({ ratio: 1 });
    await lastField.focus();
    await expect(lastField).toBeFocused();
    await expect
      .poll(async () => {
        const { last, dock } = await boxes();
        return last.y >= 0 && last.y + last.height <= dock.y;
      })
      .toBe(true);
    await expect(save).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const { dock } = await boxes();
    expect(dock.x).toBeCloseTo(0, 0);
    expect(dock.width).toBeCloseTo(320, 0);
    expect(dock.y + dock.height).toBeCloseTo(620, 0);

    await page.setViewportSize({ width: 320, height: 400 });
    await expect(bar).toHaveCSS("position", "static");
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
  },
);
