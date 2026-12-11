import { expect, navigateTo, test } from "./fixtures/app";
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
  const omittedFilter = page.getByRole("button", { name: "Not on list · 1" });
  await unusedFilter.click();
  await omittedFilter.click();
  const search = page.getByRole("searchbox", { name: "Search ingredients" });
  await search.fill("anise");

  const row = catalog.getByRole("link", { name: "Ánise" });
  await expect(catalog.getByRole("listitem")).toHaveCount(1);
  await row.getByText("Choose category").click();
  const preview = page.getByRole("dialog", { name: "Meals with Ánise", exact: true });
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(row).toBeFocused();
  await expect(category).toContainText("Uncategorized");
  await expect(unusedFilter).toHaveAttribute("aria-pressed", "true");
  await expect(omittedFilter).toHaveAttribute("aria-pressed", "true");
  await expect(search).toHaveValue("anise");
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

    const recipe = page.getByRole("link", { name: "Dinner recipe 22", exact: true });
    await recipe.evaluate((element) => element.scrollIntoView({ block: "center" }));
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
