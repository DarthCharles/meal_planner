import { expect, navigateTo, test } from "./fixtures/app";
import { mealNamed, menuId } from "./fixtures/data";

test("replacing a repeated recipe confirms the change without offering Undo", async ({
  page,
  api,
}) => {
  await page.goto(`/menus/${menuId}`);
  await page.getByRole("button", { name: "Edit menu" }).first().click();
  await page
    .getByRole("button", { name: "Change Wednesday lunch: Tuna salad", exact: true })
    .click();
  const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
  await picker.getByRole("radio", { name: "Lentil soup" }).click();
  await picker.getByRole("button", { name: "Replace meal", exact: true }).click();
  const toast = page.getByRole("region", { name: /^Menu changes/ });
  await expect(
    toast.getByText("Replaced Wednesday lunch with Lentil soup", { exact: true }),
  ).toBeVisible();
  await expect(toast.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  const [request] = api.calls("PATCH", new RegExp(`^/menus/${menuId}/slots/`));
  expect(request.body).toEqual({
    expected_meal_id: mealNamed("Tuna salad").id,
    meal_id: mealNamed("Lentil soup").id,
  });
});

test("Saved Menus lists saved weeks and opens one", async ({ page, api }) => {
  await page.goto("/");
  await navigateTo(page, "Saved Menus");
  await expect(page.getByRole("region", { name: "Saved menus", exact: true })).toBeVisible();
  expect(api.calls("GET", `/menus/${menuId}`)).toEqual([]);
  await page.getByRole("link", { name: /^This week.*Current$/ }).click();
  await expect(page).toHaveURL(`/menus/${menuId}`);
  await expect(page.getByText("Oatmeal").first()).toBeVisible();
});

test("the app speaks Spanish, including API errors", async ({ page, api }) => {
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  api.override("GET", "/settings", { status: 503, body: { error: { code: "database_busy" } } });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Hoy", exact: true })).toBeVisible();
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
