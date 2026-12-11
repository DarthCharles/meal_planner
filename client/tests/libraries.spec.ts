import { cancelEditor, editorScreen, expect, navigateTo, test } from "./fixtures/app";
import { ingredientNamed, mealNamed } from "./fixtures/data";

test("Meals files accented recipes by letter, combines filters, and keeps them on Back", async ({
  page,
  api,
}) => {
  const oatmeal = api.meals.find((meal) => meal.id === mealNamed("Oatmeal").id)!;
  oatmeal.name = "Óatmeal";
  await page.goto("/");
  await navigateTo(page, "My meals");

  const library = page.getByRole("region", { name: "Your meal library" });
  const index = page.getByRole("navigation", { name: "Recipes by letter" });
  const letter = index.getByRole("link", { name: "O", exact: true });
  await letter.focus();
  await letter.press("Enter");
  const group = library.getByRole("group", { name: "O", exact: true });
  await expect(group).toBeFocused();
  await expect(letter).toHaveAttribute("aria-current", "location");
  const recipe = group.getByRole("link", { name: "Óatmeal", exact: true });
  await expect(recipe).toHaveAccessibleDescription("Breakfast");

  const search = page.getByRole("searchbox", { name: "Search recipes" });
  await search.fill("oat");
  const breakfast = page.getByRole("radio", { name: "Breakfast" });
  await breakfast.click();
  await expect(index.getByRole("link")).toHaveText(["O"]);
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
    await expect(preview.getByRole("heading", { name: "Ingredients" })).toBeVisible();
    await expect(preview.getByText("Loading meal…", { exact: true })).toHaveCount(0);
    await preview.getByRole("button", { name: "Edit meal", exact: true }).click();
    await expect(page).toHaveURL(`${path}/edit`);
    await expect(editorScreen(page).getByText("Loading editor…", { exact: true })).toBeVisible();
    await expect(editorScreen(page).getByRole("button", { name: "Update meal" })).toHaveCount(0);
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
  await editor.getByRole("button", { name: "Update meal", exact: true }).click();
  await expect(page).toHaveURL(/\/meals\?meal=/);
  expect(api.calls("PUT", path).map(({ body }) => body)).toEqual([
    expect.objectContaining({ name: "Chilled tuna salad", instructions: current.instructions }),
  ]);
});

test("Meals browses the archive and returns to active recipes", async ({ page, api }) => {
  const recipe = api.meals.find((meal) => meal.id === mealNamed("Lentil soup").id)!;
  recipe.archived_at = "2026-12-01T00:00:00Z";
  await page.goto("/meals");

  await expect(page.getByRole("link", { name: "Lentil soup", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Archived · 1" }).click();
  await expect(page.getByRole("heading", { name: "Archived recipes" })).toBeVisible();
  await page.getByRole("link", { name: "Lentil soup", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Lentil soup", exact: true });
  await expect(preview.getByText(/^This recipe is archived/)).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Back to recipes" }).click();
  await expect(page.getByRole("link", { name: "Oatmeal", exact: true })).toBeVisible();
  expect(api.calls("GET", "/meals").some(({ query }) => query.get("archived") === "true")).toBe(
    true,
  );
});

test("Ingredients combines category, usage, and shopping filters and keeps them on Back", async ({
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
    });
  }
  await page.goto("/");
  await navigateTo(page, "My Ingredients");

  const catalog = page.getByRole("region", { name: "Ingredient catalog" });
  await expect(catalog.getByRole("heading").first()).toHaveText("Uncategorized");
  await expect(
    catalog.getByRole("link", { name: "Onion", exact: true }),
  ).toHaveAccessibleDescription("2 recipes");
  const category = page.getByRole("combobox", { name: "Category" });
  await category.click();
  await page.getByRole("option", { name: "Uncategorized", exact: true }).click();
  const unusedFilter = page.getByRole("button", { name: "Unused", exact: true });
  const omittedFilter = page.getByRole("button", { name: "Not on list · 25" });
  await unusedFilter.click();
  await omittedFilter.click();
  const search = page.getByRole("searchbox", { name: "Search ingredients" });
  await search.fill("anise");

  const row = catalog.getByRole("link", { name: "Ánise", exact: true });
  await expect(catalog.getByRole("listitem")).toHaveCount(25);
  await expect(page.getByText("· 25 uncategorized", { exact: false })).toHaveCount(0);
  const toolbar = (await page.getByTestId("collection-toolbar").boundingBox())!;
  await page.evaluate((top) => window.scrollBy(0, top + 12), toolbar.y);
  const filters = page.getByRole("button", { name: "Filters", exact: true });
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
  await expect(unusedFilter).toHaveAttribute("aria-pressed", "true");
  await expect(omittedFilter).toHaveAttribute("aria-pressed", "true");
  await expect(search).toHaveValue("anise");
  await filters.click();

  await row.click();
  const preview = page.getByRole("dialog", { name: "Meals with Ánise", exact: true });
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(row).toBeFocused();
});

test("returns from a recipe preview to the ingredient and then to the catalog", async ({
  page,
}) => {
  await page.goto("/ingredients");
  const onion = page.getByRole("link", { name: "Onion", exact: true });
  await onion.click();
  const ingredient = page.getByRole("dialog", { name: "Meals with Onion", exact: true });
  await ingredient.getByRole("button", { name: "Tuna salad", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Tuna salad", exact: true });
  await preview.getByRole("button", { name: "Back to meals", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await ingredient.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/ingredients");
  await expect(onion).toBeFocused();
});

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
  request.release();
  await expect(page.getByText(/The server is busy/)).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No recipes yet" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add recipe", exact: true }).first()).toBeVisible();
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
    const index = page.getByRole("navigation", { name: "Recipes by letter" });
    await expect(index.getByText("Z", { exact: true })).toBeInViewport();
    await expect(index.getByRole("link", { name: "A", exact: true })).toHaveAttribute(
      "aria-current",
      "location",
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
    await expect(index.getByRole("link", { name: "D", exact: true })).toHaveAttribute(
      "aria-current",
      "location",
    );
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    await expect(search).toBeInViewport();
    await expect(page.getByRole("button", { name: "Add recipe", exact: true })).toBeInViewport();
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await filters.click();
    await expect(dinner).toBeInViewport();
    await filters.click();

    await expect(filters).toHaveAttribute("aria-expanded", "false");
    const wrapper = (await page.getByTestId("collection-toolbar").boundingBox())!;
    const compact = (await page.getByTestId("compact-collection-toolbar").boundingBox())!;
    const exposedY = (compact.y + compact.height + wrapper.y + wrapper.height) / 2;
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
    const recipes = page.getByRole("region", { name: "Your meal library" }).getByRole("link");
    const toolbar = page.getByTestId("collection-toolbar");
    await expect(recipes).toHaveCount(api.meals.length);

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

for (const labels of [
  {
    locale: "en",
    category: "Category",
    all: "All",
    long: "Fruit & vegetables",
    unused: "Unused",
    omitted: /^Not on list ·/,
    choose: "Choose category for Onion powder",
  },
  {
    locale: "es",
    category: "Categoría",
    all: "Todas",
    long: "Panadería y tortillas",
    unused: "Sin usar",
    omitted: /^Fuera de la lista ·/,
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
      const unused = page.getByRole("button", { name: labels.unused, exact: true });
      const omitted = page.getByRole("button", { name: labels.omitted });
      const choose = page.getByRole("button", { name: labels.choose, exact: true });
      await expect(choose).toBeVisible();
      const marker = (await choose.boundingBox())!;
      expect(marker.width).toBeGreaterThanOrEqual(44);
      expect(marker.height).toBeGreaterThanOrEqual(44);

      for (const option of [labels.all, labels.long]) {
        if (option !== labels.all) {
          await category.click();
          await page.getByRole("option", { name: option, exact: true }).click();
        }
        const controls = [category, unused, omitted];
        for (const control of controls) {
          await expect(control).toBeInViewport({ ratio: 1 });
        }
        const label = category.getByText(labels.category, { exact: true });
        const value = category.getByText(option, { exact: true });
        for (const [text, control] of [
          [label, category],
          [value, category],
          [unused, unused],
          [omitted, omitted],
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

        const boxes = await Promise.all(controls.map((control) => control.boundingBox()));
        for (const [index, first] of boxes.entries()) {
          for (const second of boxes.slice(index + 1)) {
            const sideBySide = first!.x + first!.width <= second!.x;
            const wrapped = first!.y + first!.height <= second!.y;
            expect(sideBySide || wrapped).toBe(true);
          }
        }
        if (labels.locale === "en" && option === labels.all && page.viewportSize()!.width >= 390) {
          const [trigger, ...chips] = boxes;
          for (const chip of chips) {
            expect(chip!.y + chip!.height / 2).toBeCloseTo(trigger!.y + trigger!.height / 2);
          }
        }
      }
    },
  );
}

test(
  "letter jumps clear the expanded and collapsed toolbar",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const sample = mealNamed("Pasta");
    for (let i = 0; i < 48; i++) {
      api.meals.push({
        ...sample,
        id: `0193a1f2-0000-7000-8000-${String(6000 + i).padStart(12, "0")}`,
        name: i < 24 ? `Dinner recipe ${i}` : `Zucchini recipe ${i}`,
      });
    }
    await page.goto("/meals");
    const index = page.getByRole("navigation", { name: "Recipes by letter" });
    const filters = page.getByRole("button", { name: "Filters", exact: true });

    async function jumpTo(letter: string, expanded: boolean) {
      const link = index.getByRole("link", { name: letter, exact: true });
      await expect(link).toBeVisible();
      await link.click();
      await expect(filters).toHaveAttribute("aria-expanded", String(expanded));
      const group = page.getByRole("group", { name: letter, exact: true });
      await expect(group).toBeFocused();
      const heading = group.getByRole("heading");
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect
        .poll(async () => {
          const toolbar = page.getByTestId(
            expanded ? "collection-toolbar" : "compact-collection-toolbar",
          );
          const visible = (await toolbar.boundingBox())!;
          const toolbarBottom = visible.y + visible.height;
          const { y } = (await group.boundingBox())!;
          const headingTop = (await heading.boundingBox())!.y;
          return {
            aligned: Math.abs(y - toolbarBottom) < 1,
            headingClearsToolbar: headingTop >= toolbarBottom,
          };
        })
        .toEqual({ aligned: true, headingClearsToolbar: true });
    }

    await expect(page.getByRole("radio", { name: "Dinner", exact: true })).toBeVisible();
    await jumpTo("O", false);
    await jumpTo("L", false);
    const scrollY = await page.evaluate(() => window.scrollY);
    await filters.click();
    await expect(filters).toHaveAttribute("aria-expanded", "true");
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await jumpTo("O", true);
  },
);
