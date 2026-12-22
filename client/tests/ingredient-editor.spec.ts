import type { Locator, Page } from "@playwright/test";

import { editorScreen, expect, test } from "./fixtures/app";
import { contracts, ingredientNamed, mealNamed } from "./fixtures/data";

async function choose(editor: Locator, page: Page, field: string | RegExp, option: string) {
  await editor.getByRole("combobox", { name: field }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function openIngredient(page: Page, name: string) {
  await page.goto(`/ingredients/${ingredientNamed(name).id}/edit`);
  const editor = editorScreen(page);
  await expect(editor.getByLabel("Ingredient name", { exact: true })).toHaveValue(name);
  return editor;
}

test("saves the name, category, and buying fields together", async ({ page, api }) => {
  const editor = await openIngredient(page, "Milk");
  await choose(editor, page, "Shopping lists count it", "By the package");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByText("Choose the package you buy it in.")).toBeVisible();
  await choose(editor, page, /^Package/, "bottle");
  await editor.getByLabel("Contents of one package (optional)").fill("1000");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(
    editor.getByText("Enter both the contents and their unit, or neither."),
  ).toBeVisible();
  expect(api.calls("PATCH", /^\/ingredients\//)).toEqual([]);

  await choose(editor, page, "Contents unit", "ml");
  await editor.getByLabel("Grams per millilitre (optional)").fill("1.03");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Ingredient saved.");
  expect(api.calls("PATCH", `/ingredients/${ingredientNamed("Milk").id}`)[0].body).toEqual({
    name: "Milk",
    shopping_category: "dairy_eggs",
    buy_by: "package",
    package_name: "bottle",
    package_size: "1000",
    package_size_unit: "ml",
    grams_per_piece: null,
    grams_per_ml: "1.03",
    omit_from_shopping_list: false,
  });
});

test("shows the API's field errors beside their fields", async ({ page, api }) => {
  api.override("PATCH", /^\/ingredients\//, contracts.ingredients.invalid.response);
  const editor = await openIngredient(page, "Rice");
  const name = editor.getByLabel("Ingredient name", { exact: true });
  await expect(name).toHaveAccessibleDescription(/Renaming this ingredient updates its name/);
  await name.fill("Arroz");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByText("This field is required.", { exact: true })).toBeVisible();
  await expect(editor.getByText("Choose one of the options.", { exact: true })).toBeVisible();
  await expect(name).toHaveValue("Arroz");
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(
    /This field is required.*Renaming this ingredient updates its name/,
  );
});

test(
  "creates an ingredient and keeps editing it",
  { tag: "@responsive" },
  async ({ page, api }) => {
    await page.goto("/ingredients/new");
    const editor = editorScreen(page);
    const cancel = editor.getByRole("button", { name: "Cancel", exact: true });
    const save = editor.getByRole("button", { name: "Save ingredient", exact: true });
    const name = editor.getByLabel("Ingredient name", { exact: true });
    await expect(cancel).toHaveCSS("height", "48px");
    await name.fill("Salt");
    const fieldBox = (await name.boundingBox())!;
    const cancelBox = (await cancel.boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(saveBox.x + saveBox.width).toBeCloseTo(fieldBox.x + fieldBox.width, 0);
    if (page.viewportSize()!.width < 760) {
      expect(cancelBox.x).toBeCloseTo(fieldBox.x, 0);
      expect(cancelBox.width).toBeCloseTo(saveBox.width, 0);
    } else {
      expect(cancelBox.x).toBeGreaterThan(fieldBox.x + fieldBox.width / 2);
      expect(cancelBox.width).toBeLessThan(saveBox.width);
    }
    await editor.getByLabel("Leave it off shopping lists, like salt or water").check();
    await save.click();
    await expect(page).toHaveURL(/\/ingredients\/[0-9a-f-]{36}\/edit$/);
    expect(api.calls("POST", "/ingredients")[0].body).toMatchObject({
      name: "Salt",
      shopping_category: "uncategorized",
      buy_by: "weight",
      omit_from_shopping_list: true,
    });
  },
);

test("saves a category from the Ingredients list shortcut", async ({ page, api }) => {
  const ingredient = api.ingredients.find(({ name }) => name === "Garlic")!;
  ingredient.shopping_category = "uncategorized";
  await page.goto("/ingredients");
  await page.getByRole("button", { name: "Choose category for Garlic", exact: true }).click();
  await expect(page).toHaveURL(`/ingredients/${ingredient.id}/edit?section=category`);
  const editor = editorScreen(page);
  const category = editor.getByRole("combobox", { name: "Shopping category" });
  await expect(category).toBeFocused();

  await choose(editor, page, "Shopping category", "Dairy & eggs");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByRole("status")).toHaveText("Ingredient saved.");
  expect(api.calls("PATCH", `/ingredients/${ingredient.id}`)[0].body).toMatchObject({
    shopping_category: "dairy_eggs",
  });
});

test(
  "keeps Save and the focused fields reachable with merge and delete after the bar",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 620 });
    const editor = await openIngredient(page, "Garlic");
    const save = editor.getByRole("button", { name: "Save ingredient", exact: true });
    const bar = editor.locator('[data-slot="action-bar"]');
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect(save).toHaveCSS("height", "48px");
    const nameBox = (await editor.getByLabel("Ingredient name", { exact: true }).boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(saveBox.x + saveBox.width).toBeCloseTo(nameBox.x + nameBox.width, 0);
    if (page.viewportSize()!.width < 760) {
      expect(saveBox.width).toBeCloseTo(nameBox.width, 0);
    } else {
      expect(saveBox.width).toBeLessThan(nameBox.width / 2);
    }

    const lastField = editor.getByRole("checkbox", {
      name: "Leave it off shopping lists, like salt or water",
    });
    await lastField.focus();
    await expect(lastField).toBeFocused();
    await expect(lastField).toBeInViewport({ ratio: 1 });
    await expect(save).toBeInViewport({ ratio: 1 });
    const fieldBox = (await lastField.boundingBox())!;
    const barBox = (await bar.boundingBox())!;
    expect(fieldBox.y + fieldBox.height).toBeLessThanOrEqual(barBox.y);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const merge = editor.getByRole("button", { name: "Merge…", exact: true });
    const remove = editor.getByRole("button", { name: "Delete ingredient", exact: true });
    await expect(merge).toBeInViewport({ ratio: 1 });
    await expect(remove).toBeInViewport({ ratio: 1 });
    const endBar = (await bar.boundingBox())!;
    const mergeBox = (await merge.boundingBox())!;
    expect(endBar.y + endBar.height).toBeLessThan(mergeBox.y);
    await remove.click({ trial: true });
  },
);

test("deletes an unused ingredient and explains one in use", async ({ page, api }) => {
  const onion = await openIngredient(page, "Onion");
  await expect(onion.getByRole("button", { name: "Delete ingredient" })).toHaveCount(0);
  await expect(
    onion.getByText(/^Recipes use this ingredient, so it can’t be deleted/),
  ).toBeVisible();

  api.override("DELETE", /^\/ingredients\//, contracts.ingredients.inUse.response, 1);
  const garlic = await openIngredient(page, "Garlic");
  await garlic.getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(garlic.getByRole("alert")).toHaveText(
    "Recipes use this ingredient, so it can’t be deleted.",
  );

  await garlic.getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(page.getByRole("link", { name: "Garlic", exact: true })).toHaveCount(0);
});

test("merges an ingredient into another after confirmation", async ({ page, api }) => {
  const editor = await openIngredient(page, "Rice");
  const target = editor.getByRole("combobox", { name: "Ingredient to keep" });
  await target.fill("Pas");
  await page.getByRole("option", { name: "Pasta", exact: true }).click();
  await editor.getByRole("button", { name: "Merge…", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Merge Rice into Pasta?" });
  await confirm.getByRole("button", { name: "Merge", exact: true }).click();

  await expect(page).toHaveURL(`/ingredients/${ingredientNamed("Pasta").id}/edit`);
  await expect(page.getByRole("region", { name: "Merged Rice into Pasta." })).toBeVisible();
  expect(api.calls("POST", `/ingredients/${ingredientNamed("Rice").id}/merge`)[0].body).toEqual({
    into_id: ingredientNamed("Pasta").id,
  });
  await editorScreen(page).getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(page.getByRole("link", { name: "Rice", exact: true })).toHaveCount(0);
});

test("names the recipes that block a merge into an ingredient without a package size", async ({
  page,
}) => {
  const editor = await openIngredient(page, "Tuna can");
  await editor.getByRole("combobox", { name: "Ingredient to keep" }).fill("Garlic");
  await page.getByRole("option", { name: "Garlic", exact: true }).click();
  await editor.getByRole("button", { name: "Merge…", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Merge", exact: true }).click();
  await expect(editor.getByRole("alert")).toHaveText(
    `Some recipes measure this ingredient in packages, and the ingredient you chose has no package size. Give it one first. Recipes affected: ${mealNamed("Tuna salad").name}.`,
  );
  await expect(page).toHaveURL(`/ingredients/${ingredientNamed("Tuna can").id}/edit`);
});

test("explains a failed catalog load and retries it", async ({ page, api }) => {
  const failure = api.override("GET", "/ingredients", {
    status: 503,
    body: { error: { code: "database_busy" } },
  });
  await page.goto("/ingredients");
  await expect(page.getByText(/^Could not load ingredients\. The server is busy/)).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Retry ingredients", exact: true }).click();
  await expect(page.getByRole("link", { name: "Rice", exact: true })).toBeVisible();
});
