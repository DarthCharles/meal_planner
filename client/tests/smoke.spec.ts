// One test per screen the redesign replaces: it loads and its main action reaches the API.
import { expect, navigateTo, test } from "./fixtures/app";
import { mealNamed, menuId } from "./fixtures/data";

test("Home shows today's meals and plans next week", async ({ page, api }) => {
  await page.goto("/");
  const today = page.getByRole("region", { name: "Today’s menu" });
  await expect(today.getByText("Oatmeal")).toBeVisible();
  await page.getByRole("button", { name: "Plan next week" }).click();
  await expect(page.getByRole("link", { name: "View next week’s menu" })).toBeVisible();
  expect(api.calls("POST", "/menus").map((request) => request.body)).toEqual([
    { week_start: "2026-12-14" },
  ]);
  expect(api.calls("GET", "/home")[0].query.get("date")).toBe("2026-12-09");
});

test("the slot picker replaces a scheduled meal", async ({ page, api }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Edit menu" }).first().click();
  await page.getByRole("button", { name: "Edit Wednesday lunch" }).click();
  const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
  await picker.getByRole("radio", { name: "Lentil soup" }).click();
  await picker.getByRole("button", { name: "Replace meal", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Wednesday lunch updated to Lentil soup." }),
  ).toHaveCount(1);
  const [request] = api.calls("PATCH", new RegExp(`^/menus/${menuId}/slots/`));
  expect(request.body).toEqual({
    expected_meal_id: mealNamed("Tuna salad").id,
    meal_id: mealNamed("Lentil soup").id,
  });
});

test("My Meals lists and filters the library", async ({ page }) => {
  await page.goto("/");
  await navigateTo(page, "My meals");
  const library = page.getByRole("list", { name: "Your meal library" });
  await expect(library.getByRole("listitem")).toHaveCount(5);
  await page.getByPlaceholder("Search meals").fill("tuna");
  await expect(library.getByRole("listitem")).toHaveCount(1);
});

test("My Ingredients lists the catalog with usage", async ({ page }) => {
  await page.goto("/");
  await navigateTo(page, "My Ingredients");
  const catalog = page.getByRole("list", { name: "Ingredient catalog" });
  await expect(catalog.getByRole("listitem")).toHaveCount(10);
  await expect(catalog.getByText("Used in 2 meals")).toBeVisible();
});

test("Saved Menus lists saved weeks and opens one", async ({ page }) => {
  await page.goto("/");
  await navigateTo(page, "Saved Menus");
  await expect(page.getByRole("navigation", { name: "Saved weeks" })).toBeVisible();
  await expect(page.getByText("Oatmeal").first()).toBeVisible();
});

test("the app speaks Spanish, including API errors", async ({ page, api }) => {
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  api.override("GET", "/settings", { status: 503, body: { error: { code: "database_busy" } } });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Menú de hoy" })).toBeVisible();
  await page.goto("/settings");
  await expect(
    page.getByText("El servidor está ocupado. Intenta de nuevo en un momento."),
  ).toBeVisible();
});

test("an editor URL without a valid ID asks the API for nothing", async ({ page, api }) => {
  await page.goto("/meals/12/edit");
  await expect(page.getByText("This item is no longer available.")).toBeVisible();
  expect(api.calls("GET", "/meals/12")).toEqual([]);
});
