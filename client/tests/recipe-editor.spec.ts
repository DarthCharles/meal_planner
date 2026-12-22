import type { Dialog, Page } from "@playwright/test";

import { editorScreen, expect, openEditorFromIndex, test } from "./fixtures/app";
import { contracts, ingredientNamed, mealNamed } from "./fixtures/data";

const planSheet = (page: Page) => page.getByRole("dialog", { name: "Edit plan", exact: true });

async function addRow(
  page: Page,
  row: { name: string; quantity: string; unit: string; note?: string; pick?: boolean },
) {
  await editorScreen(page).getByRole("button", { name: "Add ingredient", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Add ingredient", exact: true });
  const more = sheet.getByRole("button", { name: "More actions", exact: true });
  await expect(more).toHaveCount(0);
  await sheet.getByRole("combobox", { name: "Ingredient name" }).fill(row.name);
  if (row.pick) await expect(more).toBeVisible();
  else await expect(more).toHaveCount(0);

  const option = row.pick ? row.name : `Add “${row.name}” as a new ingredient`;
  await sheet.getByRole("option", { name: option, exact: true }).click();
  if (row.pick) {
    await more.click();
    const menu = sheet.getByRole("menu", { name: "More actions", exact: true });
    const editLink = menu.getByRole("menuitem", { name: "Edit ingredient (opens in a new tab)" });
    await expect(menu.getByRole("menuitem")).toHaveCount(1);
    await expect(editLink).toHaveAttribute(
      "href",
      `/ingredients/${ingredientNamed(row.name).id}/edit`,
    );
    await expect(editLink).toHaveAttribute("target", "_blank");
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  }
  await sheet.getByLabel("Quantity", { exact: true }).fill(row.quantity);
  await sheet.getByRole("radio", { name: row.unit, exact: true }).click();
  if (row.note) await sheet.getByLabel("Preparation note", { exact: true }).fill(row.note);
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet).toHaveCount(0);
}

async function newMeal(page: Page) {
  await page.goto("/meals/new");
  const editor = editorScreen(page);
  await editor.getByLabel("Meal name", { exact: true }).fill("Tacos de papa");
  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  const sheet = planSheet(page);
  await sheet.getByLabel("Servings", { exact: true }).fill("2");
  await sheet.getByRole("button", { name: "Lunch", exact: true }).click();
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  return editor;
}

test("creates a recipe with a catalog ingredient and a new one", async ({ page, api }) => {
  const editor = await newMeal(page);
  await editor.getByLabel(/^Instructions/).fill("Fry and fold.");
  await addRow(page, { name: "Milk", quantity: "½", unit: "cups", pick: true });
  await addRow(page, { name: "Epazote", quantity: "2", unit: "g", note: "fresh" });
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
  await addRow(page, { name: "Epazote", quantity: "2", unit: "g" });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(editor.locator('[data-slot="action-bar"]').getByRole("alert")).toHaveText(
    "Some fields need attention.",
  );
  await expect(
    editor.getByText("Enter a whole number from 1 to 100.", { exact: true }),
  ).toBeVisible();
  await expect(editor.getByRole("button", { name: "Edit Epazote" })).toContainText(
    "Check this ingredient",
  );
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveValue("Tacos de papa");
  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  await expect(
    planSheet(page).getByText("Enter a whole number from 1 to 100.", { exact: true }),
  ).toBeVisible();
  await planSheet(page).getByRole("button", { name: "Close", exact: true }).click();
  await editor.getByRole("button", { name: "Edit Epazote", exact: true }).click();
  const row = page.getByRole("dialog", { name: "Epazote", exact: true });
  await expect(row.getByLabel("Quantity", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(row.getByLabel("Quantity", { exact: true })).toHaveValue("2");
  await row.getByRole("button", { name: "Close", exact: true }).click();

  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL("/meals");
  expect(api.calls("POST", "/meals")).toHaveLength(2);
});

test("keeps rejected ingredient messages on the correct row after a removal", async ({
  page,
  api,
}) => {
  api.override(
    "POST",
    "/meals",
    {
      status: 422,
      body: {
        error: {
          code: "validation_failed",
          fields: { "ingredients[1].quantity": [{ code: "invalid" }] },
        },
      },
    },
    1,
  );
  const editor = await newMeal(page);
  await addRow(page, { name: "Milk", quantity: "½", unit: "cups", pick: true });
  await addRow(page, { name: "Epazote", quantity: "2", unit: "g" });
  const rejected = editor.getByRole("button", { name: "Edit Epazote", exact: true });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(rejected).toContainText("Check this ingredient");

  await editor.getByRole("button", { name: "Edit Milk", exact: true }).click();
  const milk = page.getByRole("dialog", { name: "Milk", exact: true });
  await milk.getByRole("button", { name: "More actions", exact: true }).click();
  await milk.getByRole("menuitem", { name: "Remove Milk", exact: true }).click();
  await expect(rejected).toContainText("Check this ingredient");

  await rejected.click();
  const rejectedSheet = page.getByRole("dialog", { name: "Epazote", exact: true });
  await rejectedSheet.getByRole("button", { name: "More actions", exact: true }).click();
  await rejectedSheet.getByRole("menuitem", { name: "Remove Epazote", exact: true }).click();
  await editor.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(rejected).toBeFocused();
  await expect(rejected).toContainText("Check this ingredient");
  await expect(editor.getByRole("button", { name: "Edit Milk", exact: true })).toHaveCount(0);

  await rejected.click();
  const epazote = page.getByRole("dialog", { name: "Epazote", exact: true });
  const quantity = epazote.getByLabel("Quantity", { exact: true });
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  await quantity.fill("3");
  await epazote.getByRole("button", { name: "Done", exact: true }).click();
  await expect(rejected).not.toContainText("Check this ingredient");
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
  await addRow(page, { name: "Onion red", quantity: "80", unit: "pieces" });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();

  const warnings = page.getByRole("region", { name: "Recipe saved. A few things to check:" });
  await expect(warnings.getByRole("listitem")).toHaveText([
    "Check the amount of Onion red; it is unusually large or small.",
    /^Onion red was added as a new ingredient, but it looks like Onion\. If they are the same, merge them\. Edit Onion red$/,
  ]);
  await expect(page).toHaveURL(/\/meals\/[0-9a-f-]{36}\/edit$/);
  await expect(editor.getByRole("button", { name: "Save meal", exact: true })).toBeVisible();
  await warnings.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL("/meals");
});

test("measures in packages only an ingredient with a package size", async ({ page, api }) => {
  const meal = mealNamed("Tuna salad");
  await page.goto(`/meals/${meal.id}/edit`);
  const editor = editorScreen(page);
  await expect(
    editor.getByText("Changes update this saved recipe wherever it is used.", {
      exact: true,
    }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Edit Tuna can", exact: true }).click();
  const tuna = page.getByRole("dialog", { name: "Tuna can", exact: true });
  await expect(tuna.getByText("One can holds 140 g.", { exact: true })).toBeVisible();
  await expect(tuna.getByRole("radio", { name: "packages", exact: true })).toBeChecked();
  await expect(tuna.getByRole("heading", { name: "Tuna can", exact: true })).toBeFocused();
  await expect(tuna.getByRole("combobox", { name: "Ingredient name" })).toHaveValue("Tuna can");
  const actions = tuna.locator("footer");
  const more = actions.getByRole("button", { name: "More actions", exact: true });
  await more.click();
  const menu = tuna.getByRole("menu", { name: "More actions", exact: true });
  const editIngredient = menu.getByRole("menuitem", {
    name: "Edit ingredient (opens in a new tab)",
  });
  await expect(menu.getByRole("menuitem")).toHaveText([/^Edit ingredient/, "Remove"]);
  await expect(editIngredient).toHaveAttribute(
    "href",
    `/ingredients/${ingredientNamed("Tuna can").id}/edit`,
  );
  await expect(editIngredient).toHaveAttribute("target", "_blank");
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await actions.getByRole("button", { name: "Done", exact: true }).click();

  await editor.getByRole("button", { name: "Edit Mayonnaise", exact: true }).click();
  const mayonnaise = page.getByRole("dialog", { name: "Mayonnaise", exact: true });
  await expect(mayonnaise.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("⅓");
  await mayonnaise.getByRole("button", { name: "Done", exact: true }).click();

  await editor.getByRole("button", { name: "Edit Onion", exact: true }).click();
  const onion = page.getByRole("dialog", { name: "Onion", exact: true });
  await expect(onion.getByRole("radio", { name: "packages", exact: true })).toHaveCount(0);
  await onion.getByRole("radio", { name: "pieces", exact: true }).click();
  await onion.getByRole("button", { name: "Done", exact: true }).click();
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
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

for (const catalogState of ["loading", "failed"] as const) {
  test(`confirms a saved package row with the ingredient catalog ${catalogState}`, async ({
    page,
    api,
  }) => {
    const meal = mealNamed("Tuna salad");
    const held = catalogState === "loading" ? api.hold("GET", "/ingredients") : undefined;
    if (catalogState === "failed") {
      api.override("GET", "/ingredients", {
        status: 503,
        body: { error: { code: "database_busy" } },
      });
    }

    await page.goto(`/meals/${meal.id}/edit`);
    try {
      const editor = editorScreen(page);
      if (held) await held.reached;
      else
        await expect(
          editor.getByRole("alert").filter({ hasText: "Could not load ingredients." }),
        ).toBeVisible();
      const tuna = editor.getByRole("button", { name: "Edit Tuna can", exact: true });
      await tuna.click();
      const sheet = page.getByRole("dialog", { name: "Tuna can", exact: true });
      await expect(sheet.getByRole("radio", { name: "packages", exact: true })).toBeChecked();
      await sheet.getByRole("button", { name: "Increase quantity", exact: true }).click();
      await sheet.getByRole("button", { name: "Done", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await expect(tuna).toContainText("2 packages");
    } finally {
      held?.release();
    }
  });
}

async function expectDiscardPrompt(page: Page, leave: () => Promise<unknown>) {
  let message: string | undefined;
  const dismiss = async (dialog: Dialog) => {
    const text = dialog.message();
    await dialog.dismiss();
    message = text;
  };
  page.once("dialog", dismiss);
  try {
    await leave();
    await expect.poll(() => message).toBe("Discard your unsaved changes?");
  } finally {
    page.off("dialog", dismiss);
  }
}

for (const sheetKind of ["ingredient", "plan"] as const) {
  test(`protects changes in the ${sheetKind} sheet before and after Done`, async ({ page }) => {
    const meal = mealNamed("Tuna salad");
    await page.goto("/meals");
    await openEditorFromIndex(page, meal.name, "Edit meal");
    const editor = editorScreen(page);
    const sheet =
      sheetKind === "ingredient"
        ? page.getByRole("dialog", { name: "Mayonnaise", exact: true })
        : planSheet(page);
    if (sheetKind === "ingredient") {
      await editor.getByRole("button", { name: "Edit Mayonnaise", exact: true }).click();
      await sheet.getByRole("button", { name: "¾", exact: true }).click();
    } else {
      await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
      await sheet.getByRole("button", { name: "Increase servings", exact: true }).click();
    }

    await expectDiscardPrompt(page, () => page.goBack());
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Done", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expectDiscardPrompt(page, () =>
      editor.getByRole("button", { name: "Back", exact: true }).click(),
    );
    await expect(editor).toBeVisible();
  });
}

test("Undo of the only draft change restores focus and leaves the editor clean", async ({
  page,
  api,
}) => {
  const meal = api.meals.find(({ name }) => name === "Tuna salad")!;
  meal.meal_types = ["lunch", "dinner"];
  await page.goto("/meals");
  await openEditorFromIndex(page, meal.name, "Edit meal");
  const editor = editorScreen(page);
  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  const plan = planSheet(page);
  const lunch = plan.getByRole("button", { name: "Lunch", exact: true });
  await lunch.click();
  await lunch.click();
  await plan.getByRole("button", { name: "Done", exact: true }).click();

  const ingredients = editor.getByRole("region", { name: "Ingredients", exact: true });
  const announcement = ingredients.getByRole("status");
  await expect(announcement).toBeEmpty();
  const tuna = ingredients.getByRole("button", { name: "Edit Tuna can", exact: true });
  await tuna.click();
  const sheet = page.getByRole("dialog", { name: "Tuna can", exact: true });
  await sheet.getByRole("button", { name: "More actions", exact: true }).click();
  await sheet.getByRole("menuitem", { name: "Remove Tuna can", exact: true }).click();
  await expect(announcement).toHaveText("Removed Tuna can");

  const back = editor.getByRole("button", { name: "Back", exact: true });
  await expectDiscardPrompt(page, () => back.click());
  await ingredients.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(tuna).toBeFocused();
  await expect(announcement).toBeEmpty();

  const messages: string[] = [];
  const dismiss = async (dialog: Dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  };
  page.on("dialog", dismiss);
  try {
    await back.click();
    await expect(editor).toHaveCount(0);
  } finally {
    page.off("dialog", dismiss);
  }
  expect(messages).toEqual([]);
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
    const tiles = preview.getByRole("region", { name: "Ingredients", exact: true });
    await expect(tiles.getByRole("listitem")).toHaveCount(3);
    const tuna = tiles.getByRole("listitem").filter({ hasText: "Tuna can" });
    await expect(tuna).toContainText("1 can");
    await expect(tuna.getByText("drained", { exact: true })).toBeVisible();
    await expect(tiles.getByRole("listitem").filter({ hasText: "Mayonnaise" })).toContainText(
      "⅓ cup",
    );
    await expect(tiles.getByRole("listitem").filter({ hasText: "Onion" })).toContainText("½ piece");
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
  const save = editor
    .locator('[data-slot="action-bar"]')
    .getByRole("button", { name: "Save meal", exact: true });
  try {
    await preview.getByRole("button", { name: "Edit meal", exact: true }).click();
    await expect(editor.getByText("Loading editor…", { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(editor.getByLabel(/^Instructions/)).toHaveCount(0);
    await editorRequest.reached;
  } finally {
    editorRequest.release();
  }
  await expect(editor.getByText("The server is busy. Try again in a moment.")).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(editor.getByLabel(/^Instructions/)).toHaveCount(0);
  failure.stop();
  meal.instructions = "Serve over greens with a squeeze of lime.";
  await editor.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(editor.getByLabel(/^Instructions/)).toHaveValue(meal.instructions);
  await expect(save).toBeEnabled();
});

test("falls back to example options when the recipe options cannot load", async ({ page, api }) => {
  api.override("GET", "/units", { status: 503, body: { error: { code: "database_busy" } } });
  await page.goto("/meals/new");
  await expect(
    page.getByText("We couldn’t load your saved data. Showing examples for now."),
  ).toBeVisible();
  await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toBeVisible();
});

test("keeps drawer edits in the draft and restores removed ingredients with Undo", async ({
  page,
  api,
}) => {
  const meal = mealNamed("Tuna salad");
  const path = `/meals/${meal.id}`;
  await page.goto(`${path}/edit`);
  const editor = editorScreen(page);
  const row = editor.getByRole("button", { name: "Edit Mayonnaise", exact: true });
  const sheet = page.getByRole("dialog", { name: "Mayonnaise", exact: true });
  const quantity = sheet.getByLabel("Quantity", { exact: true });
  const increaseQuantity = sheet.getByRole("button", { name: "Increase quantity", exact: true });
  const decreaseQuantity = sheet.getByRole("button", { name: "Decrease quantity", exact: true });
  await row.click();
  await sheet.getByRole("button", { name: "½", exact: true }).click();
  await expect(quantity).toHaveValue("½");
  await increaseQuantity.click();
  await expect(quantity).toHaveValue("¾");
  await sheet.getByRole("button", { name: "⅓", exact: true }).click();
  await expect(quantity).toHaveValue("⅓");
  await sheet.getByRole("button", { name: "¾", exact: true }).click();
  await expect(quantity).toHaveValue("¾");
  for (const [unit, expected] of [
    ["g", "50.5"],
    ["kg", "0.6"],
  ]) {
    await sheet.getByRole("radio", { name: unit, exact: true }).click();
    await sheet.getByRole("button", { name: "½", exact: true }).click();
    await increaseQuantity.click();
    await expect(quantity).toHaveValue(expected);
  }
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(row).toBeFocused();

  await row.click();
  await expect(quantity).toHaveValue("⅓");
  await quantity.fill("1000000");
  await expect(increaseQuantity).toBeDisabled();
  await expect(decreaseQuantity).toBeEnabled();
  await sheet.getByRole("button", { name: "¼", exact: true }).click();
  await expect(quantity).toHaveValue("¼");
  await expect(decreaseQuantity).toBeDisabled();
  await expect(increaseQuantity).toBeEnabled();
  await increaseQuantity.click();
  await expect(quantity).toHaveValue("½");
  await expect(decreaseQuantity).toBeEnabled();
  await decreaseQuantity.click();
  await expect(quantity).toHaveValue("¼");
  await expect(decreaseQuantity).toBeDisabled();
  await sheet.getByRole("button", { name: "½", exact: true }).click();
  await expect(quantity).toHaveValue("½");
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(row).toContainText("½ cup");

  await row.click();
  await sheet.getByRole("button", { name: "More actions", exact: true }).click();
  await sheet.getByRole("menuitem", { name: "Remove Mayonnaise", exact: true }).click();
  await expect(row).toHaveCount(0);
  await editor.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(row).toContainText("½ cup");
  expect(api.calls("PUT", path)).toHaveLength(0);

  await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
  const plan = planSheet(page);
  const servings = plan.getByRole("spinbutton", { name: "Servings", exact: true });
  const increaseServings = plan.getByRole("button", { name: "Increase servings", exact: true });
  const decreaseServings = plan.getByRole("button", { name: "Decrease servings", exact: true });
  await expect(servings).toHaveValue(String(meal.servings));
  await servings.fill("100");
  await expect(increaseServings).toBeDisabled();
  await decreaseServings.click();
  await expect(servings).toHaveValue("99");
  await expect(increaseServings).toBeEnabled();
  await servings.fill("1");
  await expect(decreaseServings).toBeDisabled();
  await increaseServings.click();
  await expect(servings).toHaveValue("2");
  await expect(decreaseServings).toBeEnabled();
  await servings.fill(String(meal.servings));
  await increaseServings.click();
  await expect(servings).toHaveValue(String(meal.servings + 1));
  await plan.getByRole("button", { name: "Tuesday", exact: true }).click();
  await plan.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(plan.getByRole("button", { name: "Tuesday", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await plan.getByRole("button", { name: "Monday", exact: true }).click();
  await plan.getByRole("button", { name: "Done", exact: true }).click();
  await expect(editor.getByText(`Serves ${meal.servings + 1}`, { exact: false })).toBeVisible();
  expect(api.calls("PUT", path)).toHaveLength(0);

  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  expect(api.calls("PUT", path)[0].body).toMatchObject({
    servings: meal.servings + 1,
    preferred_days: ["monday"],
    ingredients: [
      expect.objectContaining({ ingredient_id: ingredientNamed("Tuna can").id }),
      expect.objectContaining({ ingredient_id: ingredientNamed("Mayonnaise").id, quantity: "½" }),
      expect.objectContaining({ ingredient_id: ingredientNamed("Onion").id }),
    ],
  });
});

test(
  "keeps the recipe actions reachable and anchors the ingredient drawer to the viewport",
  {
    tag: "@responsive",
  },
  async ({ page }) => {
    const meal = mealNamed("Tuna salad");
    const { width, height } = page.viewportSize()!;
    await page.goto(`/meals/${meal.id}/edit`);
    const editor = editorScreen(page);
    await expect(editor.getByRole("button", { name: "Back", exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expect(editor.getByRole("heading", { name: "Edit meal", exact: true })).toBeFocused();
    const bar = editor.locator('[data-slot="action-bar"]');
    const save = bar.getByRole("button", { name: "Save meal", exact: true });
    const cancel = bar.getByRole("button", { name: "Cancel", exact: true });
    await expect(bar.getByRole("button")).toHaveText(["Cancel", "Save meal"]);
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await expect(cancel).toHaveCSS("height", "48px");
    await expect(save).toHaveCSS("height", "48px");
    await expect(bar).toHaveCSS("position", "sticky");
    await expect(save).toBeInViewport({ ratio: 1 });
    const nameField = editor.getByLabel("Meal name", { exact: true });
    const nameBox = (await nameField.boundingBox())!;
    const cancelBox = (await cancel.boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(saveBox.x + saveBox.width).toBeCloseTo(nameBox.x + nameBox.width, 0);
    if (width < 760) {
      expect(cancelBox.x).toBeCloseTo(nameBox.x, 0);
      expect(cancelBox.width).toBeCloseTo(saveBox.width, 0);
    } else {
      expect(cancelBox.x).toBeGreaterThan(nameBox.x + nameBox.width / 2);
      expect(cancelBox.width).toBeLessThan(saveBox.width);
    }
    const recipeUrl = editor.getByLabel(/^Recipe URL/);
    await recipeUrl.focus();
    await expect(recipeUrl).toBeFocused();
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const field = await recipeUrl.boundingBox();
        const footer = await bar.boundingBox();
        return !!field && !!footer && field.y >= 0 && field.y + field.height <= footer.y;
      })
      .toBe(true);
    const row = editor.getByRole("button", { name: "Edit Tuna can", exact: true });
    await expect
      .poll(async () => (await row.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(48);
    await row.click();
    const sheet = page.getByRole("dialog", { name: "Tuna can", exact: true });
    await expect
      .poll(async () => {
        const bounds = await sheet.boundingBox();
        if (!bounds) return Infinity;
        return width < 760
          ? Math.abs(bounds.y + bounds.height - height)
          : Math.abs(bounds.x + bounds.width - width);
      })
      .toBeLessThanOrEqual(2);
    const actions = sheet.locator("footer");
    const more = actions.getByRole("button", { name: "More actions", exact: true });
    const done = actions.getByRole("button", { name: "Done", exact: true });
    await done.scrollIntoViewIfNeeded();
    await expect(done).toBeInViewport({ ratio: 1 });
    await expect(more).toBeInViewport({ ratio: 1 });
    await expect(more).toHaveCSS("height", "48px");
    await expect(more).toHaveCSS("width", "48px");
    await expect(done).toHaveCSS("height", "48px");
    const footer = (await actions.boundingBox())!;
    const moreButton = (await more.boundingBox())!;
    const doneButton = (await done.boundingBox())!;
    expect(moreButton.x).toBeCloseTo(footer.x, 0);
    expect(doneButton.x + doneButton.width).toBeCloseTo(footer.x + footer.width, 0);
    expect(doneButton.x).toBeGreaterThanOrEqual(moreButton.x + moreButton.width);
    expect(doneButton.width).toBeLessThan(footer.width / 2);
    const bottomInset = await sheet.evaluate((drawer) => {
      const style = getComputedStyle(drawer);
      return Number.parseFloat(style.paddingBottom) + Number.parseFloat(style.borderBottomWidth);
    });
    const drawer = (await sheet.boundingBox())!;
    expect(footer.y + footer.height).toBeCloseTo(drawer.y + drawer.height - bottomInset, 0);
    await sheet.getByRole("button", { name: "Close", exact: true }).click();
    await editor.getByRole("button", { name: "Edit plan", exact: true }).click();
    const plan = planSheet(page);
    const planFooter = plan.locator("footer");
    const planDone = planFooter.getByRole("button", { name: "Done", exact: true });
    await expect(planDone).toBeInViewport({ ratio: 1 });
    await expect(planDone).toHaveCSS("height", "48px");
    await expect(planFooter).toHaveCSS("border-top-width", "1px");
    // Measure both in one frame: the drawer may still be sliding in.
    await expect
      .poll(async () =>
        planFooter.evaluate((footerEl) => {
          const done = footerEl.querySelector("button[type=submit]")!.getBoundingClientRect();
          return Math.abs(done.right - footerEl.getBoundingClientRect().right);
        }),
      )
      .toBeLessThan(0.5);
    const planDoneBox = (await planDone.boundingBox())!;
    expect(planDoneBox.width).toBeCloseTo(doneButton.width, 0);
    await plan.getByRole("button", { name: "Close", exact: true }).click();
    if (width >= 901) {
      expect(drawer.width).toBeCloseTo(520, 0);
      const mealField = (await editor.getByLabel("Meal name", { exact: true }).boundingBox())!;
      const mealRow = (await row.boundingBox())!;
      const mealRowContent = (await row.locator(":scope > span").boundingBox())!;
      const mealPlan = (await editor.locator('[data-slot="recipe-plan-summary"]').boundingBox())!;
      const mealBar = (await bar.boundingBox())!;

      await page.goto(`/ingredients/${ingredientNamed("Tuna can").id}/edit`);
      const ingredient = editorScreen(page);
      const field = ingredient.getByLabel("Ingredient name", { exact: true });
      await expect(field).toHaveValue("Tuna can");
      const ingredientField = (await field.boundingBox())!;
      const ingredientBar = (await ingredient.locator('[data-slot="action-bar"]').boundingBox())!;
      for (const box of [mealField, mealRowContent, mealPlan]) {
        expect(box.x).toBeCloseTo(ingredientField.x, 0);
        expect(box.width).toBeCloseTo(ingredientField.width, 0);
      }
      expect(mealRow.x).toBeLessThanOrEqual(ingredientField.x);
      expect(mealRow.x + mealRow.width).toBeGreaterThanOrEqual(
        ingredientField.x + ingredientField.width,
      );
      expect(mealBar.x).toBeCloseTo(ingredientBar.x, 0);
      expect(mealBar.width).toBeCloseTo(ingredientBar.width, 0);
    }
  },
);

test(
  "fits the Spanish ingredient actions inside the phone drawer",
  { tag: "@responsive" },
  async ({ page }) => {
    test.skip(page.viewportSize()?.width !== 390, "This fits the 390px editor reference.");
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const meal = mealNamed("Tuna salad");
    await page.goto(`/meals/${meal.id}/edit`);
    await editorScreen(page).getByRole("button", { name: "Editar Tuna can", exact: true }).click();

    const sheet = page.getByRole("dialog", { name: "Tuna can", exact: true });
    const actions = sheet.locator("footer");
    const more = actions.getByRole("button", { name: "Más acciones", exact: true });
    const done = actions.getByRole("button", { name: "Listo", exact: true });
    await done.scrollIntoViewIfNeeded();

    const drawer = (await sheet.boundingBox())!;
    const row = (await actions.boundingBox())!;
    expect(row.x).toBeGreaterThanOrEqual(drawer.x);
    expect(row.x + row.width).toBeLessThanOrEqual(drawer.x + drawer.width);
    for (const control of [more, done]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      const bounds = (await control.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(row.x);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(row.x + row.width + 1);
    }
    const primary = (await done.boundingBox())!;
    expect(primary.x + primary.width).toBeCloseTo(row.x + row.width, 0);

    await more.click();
    const menu = sheet.getByRole("menu", { name: "Más acciones", exact: true });
    await expect(
      menu.getByRole("menuitem", {
        name: "Editar ingrediente (se abre en una pestaña nueva)",
      }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      menu.getByRole("menuitem", { name: "Quitar Tuna can", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    const menuBox = (await menu.boundingBox())!;
    expect(menuBox.x).toBeGreaterThanOrEqual(drawer.x);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(drawer.x + drawer.width);
    expect(menuBox.y).toBeGreaterThanOrEqual(drawer.y);
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(drawer.y + drawer.height);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();
  },
);
