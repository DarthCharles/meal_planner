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
  await editor.getByLabel("Ingredient name", { exact: true }).fill("Arroz");
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(editor.getByText("This field is required.", { exact: true })).toBeVisible();
  await expect(editor.getByText("Choose one of the options.", { exact: true })).toBeVisible();
  await expect(editor.getByLabel("Ingredient name", { exact: true })).toHaveValue("Arroz");
});

test("creates an ingredient and keeps editing it", async ({ page, api }) => {
  await page.goto("/ingredients/new");
  const editor = editorScreen(page);
  await editor.getByLabel("Ingredient name", { exact: true }).fill("Salt");
  await editor.getByLabel("Leave it off shopping lists, like salt or water").check();
  await editor.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await expect(page).toHaveURL(/\/ingredients\/[0-9a-f-]{36}\/edit$/);
  expect(api.calls("POST", "/ingredients")[0].body).toMatchObject({
    name: "Salt",
    shopping_category: "uncategorized",
    buy_by: "weight",
    omit_from_shopping_list: true,
  });
});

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
  await expect(page.getByRole("button", { name: "Garlic", exact: true })).toHaveCount(0);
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
  await expect(page.getByRole("button", { name: "Rice", exact: true })).toHaveCount(0);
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
  await expect(page.getByRole("button", { name: "Rice", exact: true })).toBeVisible();
});
