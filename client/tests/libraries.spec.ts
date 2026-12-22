import { cancelEditor, editorScreen, expect, navigateTo, test } from "./fixtures/app";
import { ingredientNamed, mealNamed } from "./fixtures/data";

test("Meals files accented recipes by letter, combines filters, and keeps them on Back", async ({
  page,
  api,
}) => {
  const oatmeal = api.meals.find((meal) => meal.id === mealNamed("Oatmeal").id)!;
  oatmeal.name = "Óatmeal";
  api.meals.find((meal) => meal.name === "Rice bowl")!.name = "Rice and oat bowl";
  api.meals.find((meal) => meal.name === "Lentil soup")!.name = "7 lentil soups";
  await page.goto("/");
  await navigateTo(page, "My meals");

  const library = page.getByRole("region", { name: "Your meal library" });
  const rail = page.getByRole("navigation", { name: "Recipes by letter" });
  const letters = ["O", "P", "R", "T", "#"];
  await expect(library.getByRole("heading", { level: 3 })).toHaveText(letters);
  await expect(rail.getByRole("link")).toHaveText(letters);
  await expect(rail.getByRole("link", { name: "Other" })).toHaveAttribute("href", "#recipes-other");
  const group = library.getByRole("group", { name: "O", exact: true });
  const recipe = group.getByRole("link", { name: "Óatmeal", exact: true });
  await expect(recipe).toHaveAccessibleDescription("Breakfast");

  const search = page.getByRole("searchbox", { name: "Search recipes" });
  await search.fill("oat");
  await expect(rail.getByRole("link")).toHaveText(["O", "R"]);
  const breakfast = page.getByRole("radio", { name: "Breakfast" });
  await breakfast.click();
  await expect(library.getByRole("listitem")).toHaveCount(1);
  await expect(rail).toHaveCount(0);
  await recipe.click();
  const preview = page.getByRole("dialog", { name: "Óatmeal", exact: true });
  await expect(preview).toBeVisible();
  await page.goBack();

  await expect(recipe).toBeFocused();
  await expect(search).toHaveValue("oat");
  await expect(breakfast).toBeChecked();

  await search.fill("no recipe");
  await expect(page.getByText("No results for “no recipe”")).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("radio", { name: "All", exact: true })).toBeChecked();
  await expect(library.getByRole("listitem")).toHaveCount(5);
});

test("a recipe row previews immediately and its editor waits for a successful detail response", async ({
  page,
  api,
}) => {
  const meal = mealNamed("Tuna salad");
  const path = `/meals/${meal.id}`;
  const request = api.hold("GET", path);
  const failure = api.override("GET", path, {
    status: 503,
    body: { error: { code: "database_busy" } },
  });
  await page.goto("/meals");

  const recipe = page.getByRole("link", { name: meal.name, exact: true });
  await expect(recipe).toHaveAttribute("href", /[?&]meal=/);
  await recipe.click();
  await request.reached;
  try {
    const preview = page.getByRole("dialog", { name: meal.name, exact: true });
    await expect(preview.getByText("Mix and serve cold.")).toBeVisible();
    const ingredients = preview.getByRole("region", { name: "Ingredients", exact: true });
    const tuna = ingredients.getByRole("listitem").filter({ hasText: "Tuna can" });
    await expect(tuna).toContainText("1 can");
    await expect(tuna.getByText("drained", { exact: true })).toBeVisible();
    const mayonnaise = ingredients.getByRole("listitem").filter({ hasText: "Mayonnaise" });
    await expect(mayonnaise).toContainText("⅓ cup");
    await expect(preview.getByText("Loading meal…", { exact: true })).toHaveCount(0);
    await preview.getByRole("button", { name: "Edit meal", exact: true }).click();
    await expect(page).toHaveURL(`${path}/edit`);
    await expect(editorScreen(page).getByText("Loading editor…", { exact: true })).toBeVisible();
    await expect(
      editorScreen(page).getByRole("button", { name: "Save meal", exact: true }),
    ).toBeDisabled();
  } finally {
    request.release();
  }

  const editor = editorScreen(page);
  await expect(editor.getByText("The server is busy. Try again in a moment.")).toBeVisible();
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveCount(0);
  expect(api.calls("PUT", path)).toHaveLength(0);

  failure.stop();
  const current = api.meals.find((entry) => entry.id === meal.id)!;
  current.instructions = "Chill for an hour before serving.";
  await editor.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(editor.getByLabel(/^Instructions/)).toHaveValue(current.instructions);
  await editor.getByLabel("Meal name", { exact: true }).fill("Chilled tuna salad");
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL(/\/meals\?meal=/);
  expect(api.calls("PUT", path).map(({ body }) => body)).toEqual([
    expect.objectContaining({ name: "Chilled tuna salad", instructions: current.instructions }),
  ]);
});

test("Meals browses the archive and returns to active recipes", async ({ page, api }) => {
  const recipe = api.meals.find((meal) => meal.id === mealNamed("Lentil soup").id)!;
  recipe.archived_at = "2026-12-01T00:00:00Z";
  recipe.recipe_url = "https://example.com/lentil-soup";
  await page.goto("/meals");

  await expect(page.getByRole("link", { name: "Lentil soup", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Archived · 1" }).click();
  await expect(page.getByRole("heading", { name: "Archived recipes" })).toBeVisible();
  const archivedRecipe = page.getByRole("link", { name: "Lentil soup", exact: true });
  await expect(archivedRecipe).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Recipes by letter" })).toHaveCount(0);
  await archivedRecipe.click();
  const preview = page.getByRole("dialog", { name: "Lentil soup", exact: true });
  await expect(preview.getByText("Archived", { exact: true })).toBeVisible();
  await expect(
    preview.getByText("This recipe stays in the menus that already have it.", { exact: true }),
  ).toBeVisible();
  await expect(preview.getByRole("button", { name: "Edit meal", exact: true })).toHaveCount(0);
  await expect(preview.getByRole("link", { name: "Open recipe", exact: true })).toHaveAttribute(
    "href",
    recipe.recipe_url,
  );
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Back to recipes" }).click();
  await expect(page.getByRole("link", { name: "Oatmeal", exact: true })).toBeVisible();
  expect(api.calls("GET", "/meals").some(({ query }) => query.get("archived") === "true")).toBe(
    true,
  );
});

test("a direct recipe preview loads tiles, retries a failure, and handles no ingredients", async ({
  page,
  api,
}) => {
  const meal = api.meals.find(({ name }) => name === "Tuna salad")!;
  meal.ingredients = [];
  const path = `/meals/${meal.id}`;
  const request = api.hold("GET", path);
  const library = api.hold("GET", "/meals");
  api.override("GET", path, { status: 503, body: { error: { code: "database_busy" } } }, 1);
  await page.goto(`/meals?meal=${meal.id}&previewName=Tuna+salad`);
  const preview = page.getByRole("dialog", { name: meal.name, exact: true });

  // The Meals list supplies placeholder data once it resolves. Hold it too,
  // so the directly opened preview exercises the state with no cached recipe.
  await request.reached;
  try {
    const tiles = preview.getByTestId("recipe-loading-tiles");
    await expect(tiles).toBeVisible();
    await expect(tiles.locator("li")).toHaveCount(3);
    const footer = preview.locator("footer");
    await expect(footer).toBeVisible();
    await expect(footer.locator('[data-slot="responsive-actions"]')).toHaveCSS("height", "48px");
    await expect(preview.getByRole("button", { name: "Edit meal" })).toHaveCount(0);
    await expect(preview.getByRole("status")).toHaveText("Loading meal…");
  } finally {
    request.release();
    library.release();
  }
  await expect(preview.getByText(/Could not load meal/)).toBeVisible();
  await preview.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(preview.getByText("2 servings · 0 ingredients", { exact: true })).toBeVisible();
  await expect(preview.getByText("No ingredients added yet.", { exact: true })).toBeVisible();
  await expect(preview.getByText("Any day", { exact: true })).toBeVisible();
  await expect(preview.getByRole("link", { name: "Open recipe", exact: true })).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Edit meal", exact: true })).toBeVisible();
});

test("Ingredients combines category and usage filters and keeps them on Back", async ({
  page,
  api,
}) => {
  const unused = {
    ...ingredientNamed("Onion powder"),
    id: "0193a1f2-0000-7000-8000-000000000701",
    name: "Ánise",
    meals: [],
    omit_from_shopping_list: true,
  };
  api.ingredients.push(unused);
  for (let i = 0; i < 24; i++) {
    api.ingredients.push({
      ...unused,
      id: `0193a1f2-0000-7000-8000-${String(5000 + i).padStart(12, "0")}`,
      name: `Seasoning with anise ${i}`,
      omit_from_shopping_list: false,
    });
  }
  const ingredients = api.hold("GET", "/ingredients");
  await page.goto("/");
  await navigateTo(page, "My Ingredients");
  try {
    await ingredients.reached;
    await expect(page.getByRole("status", { name: "Loading ingredients" })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search ingredients" })).toBeEditable();
  } finally {
    ingredients.release();
  }

  const catalog = page.getByRole("region", { name: "Ingredient catalog" });
  await expect(catalog.getByRole("heading").first()).toHaveText("Uncategorized");
  await expect(
    catalog.getByRole("link", { name: "Onion", exact: true }),
  ).toHaveAccessibleDescription("2 recipes");
  const unusedFilter = page.getByRole("button", { name: "Unused · 28", exact: true });
  await expect(page.getByRole("button", { name: /^Not on list/ })).toHaveCount(0);
  await unusedFilter.click();
  const unusedHeading = page.getByRole("heading", { name: "Unused", exact: true });
  await expect(unusedHeading).toBeVisible();
  await expect(catalog.getByRole("link", { name: "Onion", exact: true })).toHaveCount(0);

  const category = page.getByRole("combobox", { name: "Category" });
  await category.click();
  await page.getByRole("option", { name: "Uncategorized", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search ingredients" });
  await search.fill("anise");

  const row = catalog.getByRole("link", { name: "Ánise", exact: true });
  await expect(catalog.getByRole("listitem")).toHaveCount(25);
  await expect(page.getByText("· 25 uncategorized", { exact: false })).toHaveCount(0);
  const toolbar = page.getByTestId("collection-toolbar");
  const rowScrollY = await toolbar.evaluate(
    (element) => element.getBoundingClientRect().top + scrollY + 12,
  );
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  const uncategorized = catalog.getByRole("group", { name: "Uncategorized", exact: true });
  await uncategorized.evaluate((group) =>
    window.scrollBy(0, group.getBoundingClientRect().top + 24),
  );
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  const compact = (await page.getByTestId("compact-collection-toolbar").boundingBox())!;
  const bandTop = await uncategorized
    .getByRole("heading")
    .evaluate((heading) => heading.parentElement!.getBoundingClientRect().top);
  expect(bandTop).toBeCloseTo(compact.y + compact.height, 0);

  await page.evaluate((top) => window.scrollTo(0, top), rowScrollY);
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  const chooseCategory = catalog.getByRole("button", { name: "Choose category for Ánise" });
  await expect(row.getByRole("button")).toHaveCount(0);
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY).toBeGreaterThan(0);
  await chooseCategory.click();
  await expect(page).toHaveURL(`/ingredients/${unused.id}/edit?section=category`);
  const shoppingCategory = editorScreen(page).getByRole("combobox", { name: "Shopping category" });
  await expect(shoppingCategory).toBeFocused();
  await expect(shoppingCategory).toBeInViewport();
  await cancelEditor(page);

  await expect(chooseCategory).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
  await filters.click();
  await expect(category).toContainText("Uncategorized");
  await expect(unusedHeading).toBeVisible();
  await expect(search).toHaveValue("anise");
  await filters.click();

  await row.click();
  const preview = page.getByRole("dialog", { name: "Ánise", exact: true });
  await expect(preview.getByRole("tab", { name: "Recipes 0", selected: true })).toBeVisible();
  await expect(preview.getByText("Not used in any meals yet.")).toBeVisible();
  await preview.getByRole("tab", { name: "Buying", exact: true }).click();
  await expect(preview.getByRole("tabpanel").getByText("Left off the shopping list")).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(row).toBeFocused();

  await page.getByRole("button", { name: "Back to ingredients", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ingredients", exact: true })).toBeVisible();
  await expect(search).toHaveValue("anise");
  await expect(unusedFilter).toBeVisible();
});

test("returns from a recipe preview to the ingredient and then to the catalog", async ({
  page,
}) => {
  await page.goto("/ingredients");
  const onion = page.getByRole("link", { name: "Onion", exact: true });
  await onion.click();
  const ingredient = page.getByRole("dialog", { name: "Onion", exact: true });
  await expect(ingredient.getByText("Fruit & vegetables · By the piece")).toBeVisible();
  const recipes = ingredient.getByRole("tab", { name: "Recipes 2", exact: true });
  await expect(recipes).toHaveAttribute("aria-selected", "true");
  await ingredient.getByRole("tab", { name: "Buying", exact: true }).click();
  const buying = ingredient.getByRole("tabpanel", { name: "Buying" });
  await expect(buying.getByText("Fruit & vegetables", { exact: true })).toBeVisible();
  await expect(buying.getByText("By the piece", { exact: true })).toBeVisible();
  await expect(buying.getByText("Package", { exact: true })).toHaveCount(0);
  await expect(ingredient.getByRole("button", { name: "Edit ingredient" })).toBeVisible();
  await recipes.click();
  const recipeRow = ingredient.getByRole("button", { name: "Tuna salad", exact: true });
  await recipeRow.click();
  const preview = page.getByRole("dialog", { name: "Tuna salad", exact: true });
  await preview.getByRole("button", { name: "Back to meals", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(recipes).toHaveAttribute("aria-selected", "true");
  await expect(recipeRow).toBeFocused();
  await ingredient.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(onion).toBeFocused();
});

test(
  "keeps Edit ingredient in reach while recipes scroll",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const ingredient = ingredientNamed("Onion");
    const meal = mealNamed("Tuna salad");
    for (let index = 1; index <= 24; index++) {
      api.meals.push({
        ...meal,
        id: `0193a1f2-0000-7000-8000-${String(900 + index).padStart(12, "0")}`,
        name: `Weeknight salad ${index}`,
      });
    }
    await page.goto("/ingredients");
    await page.getByRole("link", { name: "Onion", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "Onion", exact: true });
    const panel = preview.getByRole("tabpanel", { name: "Recipes 26", exact: true });
    const first = panel.getByRole("button", { name: "Rice bowl", exact: true });
    const last = panel.getByRole("button", { name: "Weeknight salad 9", exact: true });
    const edit = preview.getByRole("button", { name: "Edit ingredient", exact: true });
    await first.scrollIntoViewIfNeeded();
    await expect(first).toBeInViewport();
    await expect(edit).toBeInViewport();
    await expect(edit).toHaveCSS("height", "48px");
    const beforeScroll = (await edit.boundingBox())!;
    const footer = (await preview.locator("footer").boundingBox())!;
    expect(beforeScroll.x + beforeScroll.width).toBeCloseTo(footer.x + footer.width, 0);
    if (page.viewportSize()!.width < 760) {
      expect(beforeScroll.width).toBeCloseTo(footer.width, 0);
    } else {
      expect(beforeScroll.width).toBeLessThan(footer.width / 2);
    }
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(first).not.toBeInViewport();
    expect(await edit.boundingBox()).toEqual(beforeScroll);
    await preview.getByRole("tab", { name: "Buying", exact: true }).click();
    await expect(preview.getByRole("tabpanel", { name: "Buying" })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Rice bowl", exact: true })).toHaveCount(0);
    expect(await edit.boundingBox()).toEqual(beforeScroll);
    await edit.click();
    await expect(page).toHaveURL(`/ingredients/${ingredient.id}/edit`);
  },
);

test("Meals shows loading, retries a failure, and offers a first recipe for an empty library", async ({
  page,
  api,
}) => {
  api.meals.length = 0;
  const request = api.hold("GET", "/meals");
  const failure = api.override("GET", "/meals", (request) =>
    new URL(request.url()).searchParams.has("archived")
      ? { status: 200, body: { data: [] } }
      : { status: 503, body: { error: { code: "database_busy" } } },
  );

  await page.goto("/meals");
  await request.reached;
  await expect(page.getByRole("status", { name: "Loading meals" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeEditable();
  request.release();
  await expect(page.getByText(/The server is busy/)).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No recipes yet" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add", exact: true }).first()).toBeVisible();
});

test("Ingredients gives a Spanish first-ingredient invitation when the catalog is empty", async ({
  page,
  api,
}) => {
  api.ingredients.length = 0;
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.goto("/ingredients");
  await expect(page.getByRole("heading", { name: "Aún no hay ingredientes" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test(
  "libraries keep the wireframe order and keep search and Add within reach",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const sample = mealNamed("Pasta");
    const longName = "A very long recipe name with herbs from the garden and roasted vegetables";
    for (let i = 0; i < 30; i++) {
      api.meals.push({
        ...sample,
        id: `0193a1f2-0000-7000-8000-${String(4000 + i).padStart(12, "0")}`,
        name: i === 0 ? longName : `Dinner recipe ${i}`,
      });
    }
    await page.goto("/meals");

    const search = page.getByRole("searchbox", { name: "Search recipes" });
    const dinner = page.getByRole("radio", { name: "Dinner", exact: true });
    await expect(dinner).toBeInViewport();
    expect((await dinner.boundingBox())!.y).toBeGreaterThan((await search.boundingBox())!.y);
    const group = page.getByRole("group", { name: "D", exact: true });
    await expect(group).toBeVisible();
    const [first, second] = await group.getByRole("link").all();
    const firstBounds = (await first.boundingBox())!;
    const secondBounds = (await second.boundingBox())!;
    expect(secondBounds.y).toBeGreaterThan(firstBounds.y);
    expect(secondBounds.x).toBeCloseTo(firstBounds.x, 0);
    const library = page.getByRole("region", { name: "Your meal library" });
    const rail = page.getByRole("navigation", { name: "Recipes by letter" });
    await expect(rail).toBeInViewport({ ratio: 1 });
    const toolbar = page.getByTestId("collection-toolbar");
    const libraryBounds = (await library.boundingBox())!;
    const railBounds = (await rail.boundingBox())!;
    const toolbarBounds = (await toolbar.boundingBox())!;
    expect(railBounds.x).toBeGreaterThan(libraryBounds.x + libraryBounds.width);
    expect(railBounds.x + railBounds.width).toBeLessThanOrEqual(
      toolbarBounds.x + toolbarBounds.width,
    );

    const row = page.getByRole("link", { name: longName, exact: true });
    await expect(row).toBeInViewport();
    await expect(row.getByText("Dinner", { exact: true })).toBeInViewport();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      )
      .toBe(0);

    await page.evaluate(() => window.scrollTo(0, 450));
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    await expect(search).toBeInViewport();
    await expect(page.getByRole("button", { name: "Add", exact: true })).toBeInViewport();
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await filters.click();
    await expect(dinner).toBeInViewport();
    await filters.click();

    await expect(filters).toHaveAttribute("aria-expanded", "false");
    const wrapper = (await toolbar.boundingBox())!;
    const compact = (await page.getByTestId("compact-collection-toolbar").boundingBox())!;
    const bandBottom = await group
      .getByRole("heading")
      .evaluate((heading) => heading.parentElement!.getBoundingClientRect().bottom);
    const coveredUntil = Math.max(compact.y + compact.height, bandBottom);
    const exposedY = (coveredUntil + wrapper.y + wrapper.height) / 2;
    const recipe = page.getByRole("link", { name: "Dinner recipe 22", exact: true });
    await recipe.evaluate((element, y) => {
      const row = element.getBoundingClientRect();
      window.scrollBy(0, row.top + row.height / 2 - y);
    }, exposedY);
    const scrollY = await page.evaluate(() => window.scrollY);
    await recipe.click();
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
    await expect(recipe).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);

    await page.goto("/ingredients");
    await expect(page.getByRole("button", { name: "Add", exact: true })).toBeInViewport();
    const category = page.getByRole("combobox", { name: "Category" });
    await expect(category).toBeInViewport();
    expect((await category.boundingBox())!.y).toBeGreaterThan(
      (await page.getByRole("searchbox", { name: "Search ingredients" }).boundingBox())!.y,
    );
    const pantry = page.getByRole("group", { name: "Pantry", exact: true });
    await expect(pantry).toBeVisible();
    const mayonnaise = (await pantry.getByRole("link", { name: "Mayonnaise" }).boundingBox())!;
    const pasta = (await pantry.getByRole("link", { name: "Pasta" }).boundingBox())!;
    expect(pasta.y).toBeGreaterThan(mayonnaise.y);
    expect(pasta.x).toBeCloseTo(mayonnaise.x, 0);
  },
);

test(
  "the recipe rail jumps below the visible toolbar without changing the URL",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const sample = mealNamed("Pasta");
    for (const initial of ["A", "Z"]) {
      for (let i = 0; i < 30; i++) {
        api.meals.push({
          ...sample,
          id: `0193a1f2-0000-7000-8000-${String(api.meals.length + 6000).padStart(12, "0")}`,
          name: `${initial} recipe ${i}`,
        });
      }
    }
    await page.goto("/meals");

    const rail = page.getByRole("navigation", { name: "Recipes by letter" });
    const library = page.getByRole("region", { name: "Your meal library" });
    const fullToolbar = page.getByTestId("collection-toolbar");
    const compactToolbar = page.getByTestId("compact-collection-toolbar");
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    const lastLetter = rail.getByRole("link", { name: "Z", exact: true });
    await expect(lastLetter).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await lastLetter.click();
    await expect(filters).toHaveAttribute("aria-expanded", "false");

    const lastGroup = library.getByRole("group", { name: "Z", exact: true });
    const lastHeading = lastGroup.getByRole("heading", { name: "Z", exact: true });
    await expect(lastHeading).toBeInViewport({ ratio: 1 });
    const compactBounds = (await compactToolbar.boundingBox())!;
    expect((await lastHeading.boundingBox())!.y).toBeGreaterThanOrEqual(
      compactBounds.y + compactBounds.height,
    );
    await expect(page).toHaveURL(/\/meals$/);

    await page.evaluate(() => window.scrollBy(0, 160));
    const visibleToolbar = (await compactToolbar.boundingBox())!;
    const toolbarBottom = visibleToolbar.y + visibleToolbar.height;
    expect((await lastGroup.boundingBox())!.y).toBeLessThan(toolbarBottom);
    await expect(lastHeading).toBeInViewport({ ratio: 1 });
    const bandTop = await lastHeading.evaluate(
      (heading) => heading.parentElement!.getBoundingClientRect().top,
    );
    expect(bandTop).toBeCloseTo(toolbarBottom, 0);

    await filters.click();
    await expect(filters).toHaveAttribute("aria-expanded", "true");
    await rail.getByRole("link", { name: "L", exact: true }).click();
    const earlierHeading = library.getByRole("heading", { name: "L", exact: true });
    await expect(earlierHeading).toBeInViewport({ ratio: 1 });
    const fullBounds = (await fullToolbar.boundingBox())!;
    expect((await earlierHeading.boundingBox())!.y).toBeGreaterThanOrEqual(
      fullBounds.y + fullBounds.height,
    );
    await expect(page).toHaveURL(/\/meals$/);
  },
);

test(
  "a short library keeps its scroll range and row positions when the toolbar collapses",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const sample = mealNamed("Pasta");
    api.meals.splice(0, api.meals.length);
    for (let i = 0; i < 24; i++) {
      api.meals.push({
        ...sample,
        id: `0193a1f2-0000-7000-8000-${String(3000 + i).padStart(12, "0")}`,
        name: `Pasta recipe ${i}`,
      });
    }
    await page.goto("/meals");
    const library = page.getByRole("region", { name: "Your meal library" });
    const recipes = library.getByRole("link");
    const toolbar = page.getByTestId("collection-toolbar");
    await expect(recipes).toHaveCount(api.meals.length);
    expect((await library.boundingBox())!.width).toBe((await toolbar.boundingBox())!.width);

    // Trim the fixtures so the scroll range ends just beyond the toolbar threshold.
    const first = (await recipes.nth(0).boundingBox())!;
    const second = (await recipes.nth(1).boundingBox())!;
    const rowHeight = second.y - first.y;
    const threshold = Math.ceil((await toolbar.boundingBox())!.y);
    const scrollRange = await page.evaluate(
      () => document.documentElement.scrollHeight - innerHeight,
    );
    const removeCount = Math.floor((scrollRange - threshold - 2) / rowHeight);
    expect(removeCount).toBeGreaterThan(0);
    api.meals.splice(-removeCount);
    await page.reload();
    await expect(recipes).toHaveCount(api.meals.length);

    const lastRecipe = recipes.last();
    const rowTop = await lastRecipe.evaluate((row) => row.getBoundingClientRect().top + scrollY);
    const { height, bottom } = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      bottom: document.documentElement.scrollHeight - innerHeight,
    }));
    expect(bottom).toBeGreaterThan(threshold);
    expect(bottom - threshold).toBeLessThanOrEqual(rowHeight + 2);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    const states = await filters.evaluate(async (button) => {
      const states = new Set<string>();
      for (let i = 0; i < 24; i++) {
        await new Promise(requestAnimationFrame);
        states.add(
          JSON.stringify({
            y: scrollY,
            height: document.documentElement.scrollHeight,
            expanded: button.isConnected ? button.getAttribute("aria-expanded") : null,
          }),
        );
      }
      return [...states];
    });
    expect(states).toEqual([JSON.stringify({ y: bottom, height, expanded: "false" })]);
    expect(await lastRecipe.evaluate((row) => row.getBoundingClientRect().top + scrollY)).toBe(
      rowTop,
    );
  },
);

test(
  "Spanish add buttons fit on one line in both catalogs",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));

    for (const path of ["/ingredients", "/meals"]) {
      await page.goto(path);
      const add = page
        .getByTestId("collection-toolbar")
        .getByRole("button", { name: "Agregar", exact: true });
      await expect(add).toBeInViewport({ ratio: 1 });
      const labelFits = await add.evaluate((button) => {
        const label = Array.from(button.childNodes).find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === "Agregar",
        );
        if (!label) return false;

        const range = document.createRange();
        range.selectNodeContents(label);
        const [line, ...otherLines] = Array.from(range.getClientRects());
        const bounds = button.getBoundingClientRect();
        return (
          !!line &&
          otherLines.length === 0 &&
          line.left >= bounds.left &&
          line.right <= bounds.right &&
          line.top >= bounds.top &&
          line.bottom <= bounds.bottom
        );
      });
      expect(labelFits, path).toBe(true);
    }
  },
);

for (const labels of [
  {
    locale: "en",
    category: "Category",
    all: "All",
    long: "Fruit & vegetables",
    unused: /^Unused · \d+$/,
    choose: "Choose category for Onion powder",
  },
  {
    locale: "es",
    category: "Categoría",
    all: "Todas",
    long: "Panadería y tortillas",
    unused: /^Sin usar · \d+$/,
    choose: "Elegir categoría para Onion powder",
  },
]) {
  test(
    `ingredient filter controls stay readable in ${labels.locale}`,
    { tag: "@responsive" },
    async ({ page }) => {
      await page.addInitScript(
        (locale) => localStorage.setItem("comal.locale", locale),
        labels.locale,
      );
      await page.goto("/ingredients");
      const category = page.getByRole("combobox", { name: labels.category });
      const unused = page.getByRole("button", { name: labels.unused });
      const choose = page.getByRole("button", { name: labels.choose, exact: true });
      await expect(choose).toBeVisible();

      for (const option of [labels.all, labels.long]) {
        if (option !== labels.all) {
          await category.click();
          await page.getByRole("option", { name: option, exact: true }).click();
        }
        const controls = [category, unused];
        for (const control of controls) {
          await expect(control).toBeInViewport({ ratio: 1 });
        }
        const label = category.getByText(labels.category, { exact: true });
        const value = category.getByText(option, { exact: true });
        for (const [text, control] of [
          [label, category],
          [value, category],
          [unused, unused],
        ]) {
          const bounds = (await control.boundingBox())!;
          const textFits = await text.evaluate((element, bounds) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const content = range.getBoundingClientRect();
            const box = element.getBoundingClientRect();
            return (
              content.left >= Math.max(box.left, bounds.x) - 1 &&
              content.right <= Math.min(box.right, bounds.x + bounds.width) + 1 &&
              content.top >= Math.max(box.top, bounds.y) - 1 &&
              content.bottom <= Math.min(box.bottom, bounds.y + bounds.height) + 1
            );
          }, bounds);
          expect(textFits, `visible text in ${await text.textContent()}`).toBe(true);
        }

        const categoryBox = (await category.boundingBox())!;
        const unusedBox = (await unused.boundingBox())!;
        expect(categoryBox.y + categoryBox.height).toBeLessThanOrEqual(unusedBox.y);
      }
    },
  );
}
