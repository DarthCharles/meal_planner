import { expect, navigateTo, test } from "./fixtures/app";

test("sets how many people a new menu starts with", async ({ page, api }) => {
  await page.goto("/");
  await navigateTo(page, "Household");
  const people = page.getByRole("spinbutton", { name: "People in a new menu", exact: true });
  await expect(people).toHaveValue("1");

  await people.fill("0");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a whole number from 1 to 100.");
  expect(api.calls("PATCH", "/settings")).toEqual([]);

  await people.fill("4");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  expect(api.calls("PATCH", "/settings").map((request) => request.body)).toEqual([
    { default_people_count: 4 },
  ]);
  expect(api.settings.default_people_count).toBe(4);
});

test("shows the API's message for a rejected count", async ({ page, api }) => {
  api.override("PATCH", "/settings", {
    status: 422,
    body: {
      error: {
        code: "validation_failed",
        fields: { default_people_count: [{ code: "not_an_integer" }] },
      },
    },
  });
  await page.goto("/settings");
  await page.getByRole("spinbutton", { name: "People in a new menu", exact: true }).fill("3");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a whole number.");
});

test("explains a failed load and retries it", async ({ page, api }) => {
  const failure = api.override("GET", "/settings", "abort");
  await page.goto("/settings");
  await expect(page.getByText("Could not connect. Please try again.")).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "People in a new menu" })).toHaveValue("1");
});
