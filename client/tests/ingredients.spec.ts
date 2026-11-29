import {
  cancelEditor,
  editorScreen,
  expect,
  finishIngredientSave,
  navigateTo,
  openEditorFromIndex,
  test,
} from "./fixtures/app";

test(
  "opens the ingredient catalog from navigation without fetching meals",
  { tag: "@responsive" },
  async ({ page, api }) => {
    api.ingredients = [
      { id: 2, name: "Tomato" },
      { id: 1, name: "Egg" },
    ];
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
    expect(api.reads["/ingredients"] ?? 0).toBe(0);
    await navigateTo(page, "My Ingredients");
    await expect(page).toHaveURL("/ingredients");
    await expect(page.getByRole("heading", { name: "My Ingredients" })).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Ingredient catalog" }).getByRole("listitem"),
    ).toContainText(["Egg", "Tomato"]);
    expect(api.reads["/meals"] ?? 0).toBe(0);
    expect(api.reads["/units"] ?? 0).toBe(0);
    expect(api.reads["/meal_types"] ?? 0).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  },
);

test("filters ingredients locally and clears an unmatched search", async ({ page, api }) => {
  await page.goto("/ingredients");
  const search = page.getByRole("searchbox", { name: "Search ingredients" });
  await expect(page.getByText("2 of 2 ingredients")).toBeVisible();
  const initialCatalogReads = api.reads["/ingredients"];
  await search.fill(" eGG ");
  await expect(page.getByRole("listitem")).toContainText(["Egg"]);
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("1 of 2 ingredients")).toBeVisible();
  await search.fill("Potato");
  await expect(page.getByRole("heading", { name: "No ingredients found" })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  expect(api.reads["/ingredients"]).toBe(initialCatalogReads);
});

test(
  "wraps long ingredient names in a single preview button",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const name = "FireRoastedTomatoesWithBasilGarlicAndExtraVirginOliveOil";
    api.ingredients = [{ id: 99, name }];
    await page.goto("/ingredients");

    const row = page.getByRole("button", { name, exact: true });
    await expect(row).toHaveAccessibleDescription("Unused");
    const label = row.getByText(name, { exact: true });
    expect(await label.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    await row.click();
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Edit ingredient", exact: true }),
    ).toBeVisible();
  },
);

test("shows a genuine empty catalog", async ({ page, api }) => {
  api.ingredients = [];
  await page.goto("/ingredients");
  await expect(page.getByRole("heading", { name: "No ingredients yet" })).toBeVisible();
  await expect(
    page.getByText("Add your first ingredient here or while creating a meal."),
  ).toBeVisible();
});

test("shows loading and retries a failed catalog request", async ({ page, api }) => {
  let release!: () => void;
  api.readBarriers["/ingredients"] = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.readErrors["/ingredients"] = "Catalog unavailable";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ingredients");
  const loading = page.getByRole("status", { name: "Loading ingredients", exact: true });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveAttribute("aria-busy", "true");
  await expect(loading.getByRole("button")).toHaveCount(0);
  expect(
    await loading.evaluate((element) =>
      [...element.querySelectorAll("*")].every(
        (child) => getComputedStyle(child).animationName === "none",
      ),
    ),
  ).toBe(true);
  release();
  await expect(page.getByText(/Could not load ingredients/)).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No ingredients yet" })).toHaveCount(0);
  delete api.readErrors["/ingredients"];
  await page.getByRole("button", { name: "Retry ingredients" }).click();
  await expect(page.getByRole("listitem")).toContainText(["Egg", "Tomato"]);
});

test("creates an ingredient with validation and makes it available in a meal form", async ({
  page,
  api,
}) => {
  await page.goto("/ingredients");
  const add = page.getByRole("button", { name: "+ Add ingredient", exact: true });
  await add.click();
  const dialog = page.getByRole("region", { name: "Add ingredient", exact: true });
  await expect(dialog.getByRole("button", { name: "Delete ingredient", exact: true })).toHaveCount(
    0,
  );
  await dialog.getByRole("button", { name: "Save ingredient" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter an ingredient name.");
  expect(api.ingredientSaves).toHaveLength(0);
  await dialog.getByRole("textbox", { name: "Ingredient name" }).fill("  Potato  ");
  await dialog.getByRole("button", { name: "Save ingredient" }).click();
  await expect(page).toHaveURL("/ingredients/3/edit");
  await finishIngredientSave(page);
  await expect(add).toBeFocused();
  await expect(page.getByRole("listitem")).toContainText(["Egg", "Potato", "Tomato"]);
  expect(api.ingredientSaves).toEqual([
    {
      method: "POST",
      path: "/ingredients",
      body: { name: "Potato", shopping_category: "uncategorized" },
    },
  ]);
  await navigateTo(page, "My meals");
  await page.getByRole("button", { name: "+ Add meal", exact: true }).click();
  const mealDialog = editorScreen(page);
  await mealDialog.getByRole("button", { name: "Add ingredient", exact: true }).click();
  await mealDialog.getByRole("combobox", { name: "Ingredient name" }).fill("Potato");
  await expect(mealDialog.getByRole("option", { name: "Potato", exact: true })).toBeVisible();
});

test("renames ingredients in cached meals and menus", async ({ page, api }) => {
  await page.goto("/meals");
  await expect(page.getByPlaceholder("Search meals")).toBeVisible();
  await navigateTo(page, "My Ingredients");
  await openEditorFromIndex(page, "Egg", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  await expect(dialog.getByRole("textbox", { name: "Ingredient name" })).toHaveValue("Egg");
  await dialog.getByRole("textbox", { name: "Ingredient name" }).fill("Free range egg");
  await dialog.getByRole("button", { name: "Save ingredient" }).click();
  await finishIngredientSave(page);
  await expect(dialog).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  expect(api.ingredientSaves).toEqual([
    {
      method: "PUT",
      path: "/ingredients/1",
      body: { name: "Free range egg", shopping_category: "uncategorized" },
    },
  ]);
  const mealReads = api.reads["/meals"];
  await navigateTo(page, "My meals");
  await openEditorFromIndex(page, "Huevos a la mexicana", "Edit meal");
  await expect(
    editorScreen(page).getByRole("button", { name: "Edit Free range egg", exact: true }),
  ).toBeVisible();
  await cancelEditor(page);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  expect(api.reads["/meals"]).toBe(mealReads);
  await navigateTo(page, "My menu");
  await page
    .getByRole("button", { name: /Huevos a la mexicana/ })
    .first()
    .click();
  await expect(page.getByRole("dialog").getByText(/Free range egg/)).toBeVisible();
});

test("preserves failed edits, prevents duplicate saves, and cancels without saving", async ({
  page,
  api,
}) => {
  await page.goto("/ingredients");
  await openEditorFromIndex(page, "Egg", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  const name = dialog.getByRole("textbox", { name: "Ingredient name" });
  await name.fill("Tomato");
  api.ingredientSaveError = "name: has already been taken";
  let release!: () => void;
  api.ingredientSaveBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  await dialog.getByRole("button", { name: "Save ingredient" }).click();
  await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  release();
  await expect(dialog.getByRole("alert")).toHaveText("name: has already been taken");
  await expect(name).toHaveValue("Tomato");
  await cancelEditor(page);
  const egg = page.getByRole("button", { name: "Egg", exact: true });
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await expect(egg).toBeFocused();
  expect(api.ingredientSaves).toHaveLength(1);
  await page.getByRole("button", { name: "+ Add ingredient", exact: true }).click();
  await page.getByRole("textbox", { name: "Ingredient name" }).fill("Unsaved onion");
  await cancelEditor(page);
  expect(api.ingredientSaves).toHaveLength(1);
  await expect(page.getByText("Unsaved onion", { exact: true })).toHaveCount(0);
});

test(
  "shows usage counts in rows and opens linked meals from the ingredient modal",
  { tag: "@responsive" },
  async ({ page, api }) => {
    await page.goto("/ingredients");
    const egg = page.getByRole("button", { name: "Egg", exact: true });
    await expect(egg).toHaveAccessibleDescription("Used in 1 meal");
    await expect(egg.getByText("Huevos a la mexicana", { exact: true })).toHaveCount(0);
    const tomato = page.getByRole("button", { name: "Tomato", exact: true });
    await expect(tomato).toHaveAccessibleDescription("Unused");
    expect(api.reads["/meals"] ?? 0).toBe(0);
    await egg.click();
    const ingredientDialog = page.getByRole("dialog", { name: "Meals with Egg", exact: true });
    await expect(
      ingredientDialog.getByRole("button", { name: "Delete ingredient", exact: true }),
    ).toHaveCount(0);
    const usage = ingredientDialog;
    const help = usage.getByText("Meals using this ingredient", { exact: true });
    await expect(help).toBeVisible();
    await expect(async () => {
      const [titleBounds, helpBounds, closeBounds] = await Promise.all([
        usage.getByRole("heading", { name: "Meals with Egg" }).boundingBox(),
        help.boundingBox(),
        usage.getByRole("button", { name: "Close", exact: true }).boundingBox(),
      ]);
      const titleToContentGap = helpBounds!.y - (titleBounds!.y + titleBounds!.height);
      expect(titleToContentGap).toBeGreaterThanOrEqual(8);
      expect(titleToContentGap).toBeLessThanOrEqual(24);
      expect(titleBounds!.x + titleBounds!.width).toBeLessThanOrEqual(closeBounds!.x);
      expect(closeBounds!.width).toBeGreaterThanOrEqual(44);
      expect(closeBounds!.height).toBeGreaterThanOrEqual(44);
    }).toPass({ timeout: 5000 });
    await usage.getByRole("button", { name: "Huevos a la mexicana", exact: true }).click();
    const mealDialog = page.getByRole("dialog", { name: "Huevos a la mexicana", exact: true });
    await expect(mealDialog.getByText("Eggs with tomato, onion, and chile.")).toBeVisible();
    const initialMealReads = api.reads["/meals/1"];
    expect(initialMealReads).toBeGreaterThan(0);
    expect(api.reads["/meals"] ?? 0).toBe(0);
    await page.keyboard.press("Escape");
    await expect(egg).toBeFocused();
    await egg.click();
    await page
      .getByRole("dialog", { name: "Meals with Egg", exact: true })
      .getByRole("button", { name: "Huevos a la mexicana", exact: true })
      .click();
    await expect(mealDialog.getByText("Eggs with tomato, onion, and chile.")).toBeVisible();
    expect(api.reads["/meals/1"]).toBe(initialMealReads);
  },
);

test("retries a failed meal opened from ingredient usage", async ({ page, api }) => {
  api.readErrors["/meals/1"] = "Meal unavailable";
  await page.goto("/ingredients");
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Huevos a la mexicana", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Huevos a la mexicana", exact: true });
  await expect(dialog.getByText(/Could not load meal/)).toBeVisible();
  delete api.readErrors["/meals/1"];
  await dialog.getByRole("button", { name: "Retry meal" }).click();
  await expect(dialog.getByText("Eggs with tomato, onion, and chile.")).toBeVisible();
});

test("updates cached ingredient usage after changing a meal's ingredients", async ({
  page,
  api,
}) => {
  await page.goto("/ingredients");
  const egg = page.getByRole("button", { name: "Egg", exact: true });
  await expect(egg).toBeVisible();
  const initialCatalogReads = api.reads["/ingredients"];
  await egg.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Huevos a la mexicana", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Edit meal", exact: true }).click();
  const form = page.getByRole("region", { name: "Edit meal", exact: true });
  await form.getByRole("button", { name: "Edit Egg", exact: true }).click();
  const ingredient = form.getByRole("combobox", { name: "Ingredient name" });
  await ingredient.fill("Tomato");
  await form.getByRole("option", { name: "Tomato", exact: true }).click();
  await form.getByRole("button", { name: "Update meal", exact: true }).click();
  await expect(form).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await expect(egg).toHaveAccessibleDescription("Unused");
  const tomato = page.getByRole("button", { name: "Tomato", exact: true });
  await expect(tomato).toHaveAccessibleDescription("Used in 1 meal");
  await tomato.click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Huevos a la mexicana", exact: true }),
  ).toBeVisible();
  expect(api.reads["/ingredients"]).toBe(initialCatalogReads);
});

test("deletes an unused ingredient from its dialog and updates the shared catalog", async ({
  page,
  api,
}) => {
  await page.goto("/ingredients");
  await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  await openEditorFromIndex(page, "Tomato", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  let release!: () => void;
  api.ingredientDeleteBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  await dialog.getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Deleting…", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Save ingredient", exact: true })).toBeDisabled();
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tomato", exact: true })).toHaveCount(0);
  await expect(page.getByText("1 of 1 ingredient")).toBeVisible();
  expect(api.ingredientDeletes).toEqual([2]);
  await navigateTo(page, "My meals");
  await page.getByRole("button", { name: "+ Add meal", exact: true }).click();
  const mealDialog = editorScreen(page);
  await mealDialog.getByRole("button", { name: "Add ingredient", exact: true }).click();
  await mealDialog.getByRole("combobox", { name: "Ingredient name" }).fill("Tomato");
  await expect(mealDialog.getByRole("option", { name: "Tomato", exact: true })).toHaveCount(0);
  await expect(
    mealDialog.getByRole("option", { name: "Add “Tomato” as a new ingredient", exact: true }),
  ).toBeVisible();
});

test("keeps the ingredient and draft after a failed deletion and allows retry", async ({
  page,
  api,
}) => {
  api.ingredients = [{ id: 2, name: "Tomato" }];
  api.ingredientDeleteError =
    "Cannot delete an ingredient used by meals. Remove it from those meals first.";
  await page.goto("/ingredients");
  await openEditorFromIndex(page, "Tomato", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  await dialog.getByRole("textbox", { name: "Ingredient name" }).fill("Draft tomato");
  await dialog.getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(api.ingredientDeleteError);
  await expect(dialog.getByRole("textbox", { name: "Ingredient name" })).toHaveValue(
    "Draft tomato",
  );
  expect(api.ingredients).toEqual([{ id: 2, name: "Tomato" }]);
  api.ingredientDeleteError = null;
  await dialog.getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No ingredients yet" })).toBeVisible();
  expect(api.ingredientDeletes).toEqual([2, 2]);
});

test("a deletion completed after leaving cannot close a different ingredient editor", async ({
  page,
  api,
}) => {
  let release!: () => void;
  api.ingredientDeleteBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/ingredients");
  await openEditorFromIndex(page, "Tomato", "Edit ingredient");
  await editorScreen(page).getByRole("button", { name: "Delete ingredient", exact: true }).click();
  await expect(
    editorScreen(page).getByRole("button", { name: "Deleting…", exact: true }),
  ).toBeDisabled();
  await cancelEditor(page);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await openEditorFromIndex(page, "Egg", "Edit ingredient");
  await expect(editorScreen(page).getByLabel("Ingredient name", { exact: true })).toHaveValue(
    "Egg",
  );
  release();
  await expect(
    page.getByRole("button", { name: "Tomato", exact: true, includeHidden: true }),
  ).toHaveCount(0);
  await expect(page).toHaveURL("/ingredients/1/edit");
  await expect(editorScreen(page).getByLabel("Ingredient name", { exact: true })).toHaveValue(
    "Egg",
  );
});
