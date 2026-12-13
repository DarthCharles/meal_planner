import type { Page } from "@playwright/test";

import { editorScreen, expect, navigateTo, test } from "./fixtures/app";
import { mealNamed } from "./fixtures/data";

const unauthorized = { status: 401, body: { error: { code: "unauthenticated" } } };
const meal = mealNamed("Tuna salad");

function signIn(page: Page) {
  return page.getByRole("button", { name: "Sign in", exact: true });
}

for (const { label, path } of [
  { label: "saved menus", path: "/saved-menus#weeks" },
  { label: "an editor", path: `/meals/${meal.id}/edit?from=bookmark#ingredients` },
  { label: "a preview", path: `/saved-menus?meal=${meal.id}#preview` },
]) {
  test(`returns to ${label} after sign-in`, async ({ page, api }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("mock-auth0-session")) {
        sessionStorage.setItem("mock-auth0-session", "signed-out");
      }
    });
    await page.goto(path);
    await expect(signIn(page)).toBeVisible();
    expect(api.requests).toHaveLength(0);

    await signIn(page).click();
    if (label === "an editor") {
      await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toHaveValue(
        meal.name,
      );
    } else if (label === "a preview") {
      await expect(page.getByRole("dialog", { name: meal.name })).toBeVisible();
    } else {
      await expect(page.getByRole("navigation", { name: "Saved weeks" })).toBeVisible();
    }
    await expect(page).toHaveURL(path);
  });
}

test("shows an initialization failure and permits a fresh sign-in", async ({ page, api }) => {
  await page.goto("/callback?code=mock&state=mock");
  await expect(page.getByRole("alert")).toHaveText("Couldn’t sign in to Comal.");
  expect(api.requests).toHaveLength(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("replaces an unsafe callback destination with Home", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "mock-auth0-transaction",
      JSON.stringify({ returnTo: "//unsafe.invalid/" }),
    );
  });
  await page.goto("/callback?code=mock&state=mock");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
});

test("the sign-in button fits the viewport", { tag: "@responsive" }, async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("mock-auth0-session", "signed-out"));
  await page.goto("/");
  await expect(signIn(page)).toBeInViewport({ ratio: 1 });
  const height = await signIn(page).evaluate((button) => button.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
});

test("concurrent expired reads share one renewal and replay with the fresh token", async ({
  page,
  api,
}) => {
  const hold = api.hold("GET", "/meals");
  api.override("GET", "/meals", unauthorized, 2);
  await page.goto("/meals");
  await expect.poll(() => api.calls("GET", "/meals").length).toBe(2);
  await page.evaluate(() => {
    window.mockAuth0.holdRenewal = true;
  });
  hold.release();
  await expect.poll(() => page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
  await page.evaluate(() => window.mockAuth0.releaseRenewal?.());

  await expect(page.getByRole("link", { name: meal.name, exact: true })).toBeVisible();
  await expect
    .poll(() => api.calls("GET", "/meals").map(({ headers }) => headers.authorization))
    .toEqual([
      "Bearer initial-token",
      "Bearer initial-token",
      "Bearer renewed-token-1",
      "Bearer renewed-token-1",
    ]);
  expect(await page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
});

test("an expired write keeps the form open and waits for the user to resubmit", async ({
  page,
  api,
}) => {
  api.override("PATCH", "/settings", unauthorized, 1);
  await page.goto("/settings");
  const people = page.getByRole("spinbutton", { name: "People in a new menu" });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await people.fill("4");
  await save.click();
  await expect(page.getByRole("alert")).toHaveText("Your session couldn’t be verified. Try again.");
  await expect(people).toHaveValue("4");
  expect(api.calls("PATCH", "/settings")).toHaveLength(1);

  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  expect(api.calls("PATCH", "/settings").map(({ headers }) => headers.authorization)).toEqual([
    "Bearer initial-token",
    "Bearer renewed-token-1",
  ]);
});

test("clears cached data before signing in again", async ({ page, api }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
  expect(await cachedQueries(page)).toBeGreaterThan(0);

  const hold = api.hold("GET", "/settings");
  api.override("GET", "/settings", unauthorized, 1);
  await navigateTo(page, "Household");
  await hold.reached;
  await page.evaluate(() => {
    window.mockAuth0.renewalError = "interaction_required";
  });
  hold.release();
  await expect(signIn(page)).toBeVisible();
  await expect(page).toHaveURL("/settings");
  await expect.poll(() => cachedQueries(page)).toBe(0);
  expect(api.calls("GET", "/settings")).toHaveLength(1);
  await signIn(page).click();
  await expect(page.getByRole("spinbutton", { name: "People in a new menu" })).toBeVisible();
  await expect(page).toHaveURL("/settings");
});

test("retries unavailable authentication in the editor without showing example data", async ({
  page,
  api,
}) => {
  api.override(
    "GET",
    "/meal_types",
    { status: 503, body: { error: { code: "authentication_unavailable" } } },
    1,
  );
  await page.goto("/meals/new");
  const editor = editorScreen(page);
  await expect(
    editor.getByText("We couldn’t verify your session right now. Try again in a moment."),
  ).toBeVisible();
  await expect(editor.getByText(/Showing examples/)).toHaveCount(0);
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(editor.getByLabel("Meal name", { exact: true })).toBeVisible();
});

test("a catalog authentication failure preserves the draft through retry", async ({
  page,
  api,
}) => {
  api.override("GET", "/units", "abort", 1);
  const path = `/meals/${meal.id}/edit`;
  await page.goto(path);
  const editor = editorScreen(page);
  const name = editor.getByLabel("Meal name", { exact: true });
  const save = editor.getByRole("button", { name: "Update meal", exact: true });
  const retry = editor.getByRole("button", { name: "Try again", exact: true });
  await name.fill("Unsaved recipe");
  await expect(save).toBeDisabled();

  api.override(
    "GET",
    "/units",
    { status: 503, body: { error: { code: "authentication_unavailable" } } },
    1,
  );
  await retry.click();
  await expect(
    editor.getByText("We couldn’t verify your session right now. Try again in a moment."),
  ).toBeVisible();
  await expect(editor.getByText(/Showing examples/)).toHaveCount(0);
  await expect(name).toHaveValue("Unsaved recipe");
  await expect(save).toBeDisabled();

  await retry.click();
  await expect(save).toBeEnabled();
  await expect(name).toHaveValue("Unsaved recipe");
  expect(api.calls("PUT", `/meals/${meal.id}`)).toHaveLength(0);
});

async function cachedQueries(page: Page) {
  return page.evaluate(async () => {
    const modulePath = "/src/queryClient.ts";
    const { queryClient }: typeof import("../src/queryClient") = await import(modulePath);
    return queryClient.getQueryCache().getAll().length;
  });
}

test("signing out clears the other tab’s data and discards its draft", async ({
  page,
  context,
}) => {
  await page.goto("/settings");
  await expect(page.getByRole("spinbutton", { name: "People in a new menu" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/meals/new");
  const name = editorScreen(other).getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(other)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(signIn(other)).toBeVisible();
  await expect(other).toHaveURL("/meals/new");
  await expect(editorScreen(other)).toHaveCount(0);
  await expect.poll(() => cachedQueries(other)).toBe(0);
  expect(await other.evaluate(() => window.mockAuth0.localLogouts)).toBe(1);

  await signIn(other).click();
  await expect(name).toHaveValue("");
});
