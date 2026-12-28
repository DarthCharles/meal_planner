import type { Meal, MealTypeCode } from "@api/types";

import {
  cancelEditor,
  editorScreen,
  expect,
  navigateTo,
  saveNewRecipe,
  test,
} from "./fixtures/app";
import { mealNamed } from "./fixtures/data";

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
    const tuna = ingredients.getByRole("listitem").filter({ hasText: "Canned tuna in water" });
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
  await page.getByRole("button", { name: "Archived · 2" }).click();
  await expect(page.getByRole("heading", { name: "Archived recipes" })).toBeVisible();
  const archivedRecipe = page.getByRole("link", { name: "Lentil soup", exact: true });
  await expect(archivedRecipe).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Recipes by letter" }).getByRole("link"),
  ).toHaveText(["G", "L"]);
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

test("Meals shows loading, retries a failure, and offers the cookbook", async ({ page, api }) => {
  api.meals.length = 0;
  const request = api.hold("GET", "/meals");
  const failure = api.override("GET", "/meals", (request) =>
    new URL(request.url()).searchParams.has("archived")
      ? { status: 200, body: { data: [] } }
      : { status: 503, body: { error: { code: "database_busy" } } },
  );
  const cookbook = page.getByRole("link", { name: "Choose from the cookbook" });
  await page.goto("/meals");
  await request.reached;
  await expect(page.getByRole("status", { name: "Loading meals" })).toBeVisible();
  await expect(cookbook).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeEditable();
  request.release();
  await expect(page.getByText(/The server is busy/)).toBeVisible();
  await expect(cookbook).toHaveCount(0);
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(cookbook).toBeVisible();
  await expect(page.getByText("You have no recipes yet.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Meals", exact: true })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByText("0 recipes", { exact: true })).toBeVisible();

  const add = page.getByRole("button", { name: "Add", exact: true });
  await add.press("Enter");
  await cancelEditor(page);
  await expect(add).toBeFocused();
  await add.press("Enter");
  await saveNewRecipe(page, "Chilaquiles");
  await expect(page).toHaveURL("/meals");
  const recipe = page.getByRole("link", { name: "Chilaquiles", exact: true });
  await expect(recipe).toBeVisible();
  await expect(add).toBeFocused();
  await expect(cookbook).toBeVisible();

  const position = await recipe.boundingBox();
  const refresh = api.hold("GET", "/meals");
  try {
    const activeMeals = page.waitForRequest((request) => request.url().endsWith("/api/meals"));
    await page.clock.setFixedTime(await page.evaluate(() => Date.now() + 31_000));
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await activeMeals;
    await refresh.reached;
    // Let React render the pending fetch while the fixture keeps the response on hold.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(cookbook).toBeVisible();
    expect(await recipe.boundingBox()).toEqual(position);
  } finally {
    refresh.release();
  }
});

test(
  "Meals keeps its cookbook and archive within reach when every recipe is archived",
  { tag: "@responsive" },
  async ({ page, api }) => {
    for (const meal of api.meals) meal.archived_at = "2026-12-01T00:00:00Z";
    await page.goto("/meals");
    const cookbook = page.getByRole("link", { name: "Choose from the cookbook" });
    const archive = page.getByRole("button", { name: /^Archived · / });
    await expect(cookbook).toBeInViewport({ ratio: 1 });
    await expect(archive).toBeInViewport({ ratio: 1 });
    await archive.press("Enter");
    await expect(page.getByRole("heading", { name: "Archived recipes" })).toBeVisible();
    await expect(cookbook).toHaveCount(0);
    const back = page.getByRole("button", { name: "Back to recipes" });
    await expect(back).toBeFocused();
    await back.press("Enter");
    await expect(cookbook).toBeVisible();
    await expect(archive).toBeFocused();
  },
);

for (const labels of [
  {
    locale: "en",
    multiple: "Add 3 more breakfasts and 4 more dinners to avoid repeats in a week.",
    single: "Add 1 more dinner to avoid repeats in a week.",
    action: "Choose from the cookbook",
    breakfast: "Breakfast",
    all: "All",
    archive: /^Archived · /,
    back: "Back to recipes",
  },
  {
    locale: "es",
    multiple: "Te faltan 3 desayunos y 4 cenas para no repetir en la semana.",
    single: "Te falta 1 cena para no repetir en la semana.",
    action: "Elegir del recetario",
    breakfast: "Desayuno",
    all: "Todas",
    archive: /^Archivadas · /,
    back: "Volver a las recetas",
  },
]) {
  test(
    `Meals offers the cookbook for recipe shortfalls in ${labels.locale}`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      const sample = mealNamed("Pasta");
      const meals: Meal[] = [];
      function addRecipes(
        count: number,
        mealTypes: MealTypeCode[],
        archivedAt: string | null = null,
      ) {
        for (let index = 0; index < count; index += 1) {
          const number = meals.length + 1;
          meals.push({
            ...sample,
            id: `0193a1f2-0000-7000-8000-${String(4000 + number).padStart(12, "0")}`,
            name: `Recipe ${number}`,
            meal_types: mealTypes,
            archived_at: archivedAt,
          });
        }
      }
      addRecipes(3, ["breakfast", "lunch", "dinner"]);
      addRecipes(1, ["breakfast", "lunch"]);
      addRecipes(3, ["lunch"]);
      addRecipes(1, ["breakfast", "dinner"], "2026-12-01T00:00:00Z");
      api.meals = meals;
      await page.addInitScript(
        (locale) => localStorage.setItem("comal.locale", locale),
        labels.locale,
      );
      await page.goto("/meals");

      const action = page.getByRole("link", { name: labels.action, exact: true });
      const notice = page.getByRole("status").filter({ has: action });
      await expect(notice).toContainText(labels.multiple);
      await expect(action).toBeInViewport({ ratio: 1 });
      const viewport = page.viewportSize()!;
      const box = (await notice.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(await notice.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        box.width,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);

      const search = page.getByRole("searchbox");
      await search.fill("Recipe");
      await expect(action).toHaveCount(0);
      await search.clear();
      await expect(action).toBeVisible();
      await page.getByRole("radio", { name: labels.breakfast, exact: true }).click();
      await expect(action).toHaveCount(0);
      await page.getByRole("radio", { name: labels.all, exact: true }).click();
      await expect(action).toBeVisible();
      await page.getByRole("button", { name: labels.archive }).click();
      await expect(action).toHaveCount(0);
      await page.getByRole("button", { name: labels.back, exact: true }).click();
      await expect(action).toBeVisible();

      addRecipes(3, ["breakfast", "dinner"]);
      await page.reload();
      await expect(notice).toContainText(labels.single);
      await action.press("Enter");
      await expect(page).toHaveURL("/cookbook");

      addRecipes(1, ["dinner"]);
      await page.goto("/meals");
      await expect(page.getByRole("link", { name: "Recipe 12", exact: true })).toBeVisible();
      await expect(action).toHaveCount(0);
    },
  );
}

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
    choose: "Elegir categoría para Cebolla en polvo",
  },
]) {
  test(
    `ingredient filter controls stay readable in ${labels.locale}`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      await page.addInitScript(
        (locale) => localStorage.setItem("comal.locale", locale),
        labels.locale,
      );
      // One of the household's own, without a section, and one that no recipe uses.
      const own = api.ingredients.find(({ name_en }) => name_en === "Onion powder")!;
      own.listed = false;
      own.shopping_category = "uncategorized";
      api.ingredients.push({ ...own, id: "0193a1f2-0000-7000-8000-000000000701" });
      await page.goto("/ingredients");
      const category = page.getByRole("combobox", { name: labels.category });
      const unused = page.getByRole("button", { name: labels.unused });
      const choose = page.getByRole("button", { name: labels.choose, exact: true }).first();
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
