import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures/app";
import { contracts, menuId, startedList } from "./fixtures/data";

const screenPath = `/menus/${menuId}/shopping-list`;
const listPath = `/menus/${menuId}/shopping_list`;
const itemPath = new RegExp(`^${listPath}/items/`);
const receipt = (page: Page) => page.getByRole("region", { name: "Shopping receipt", exact: true });

async function setVisibility(page: Page, visibilityState: "visible" | "hidden") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visibilityState);
}

test("previews the menu, starts shopping, and keeps a check without reading again", async ({
  page,
  api,
}) => {
  await page.goto(screenPath);
  await expect(receipt(page).getByText("For 3 people", { exact: true })).toBeVisible();
  await expect(receipt(page).getByRole("button", { name: "Tuna can", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  await page.getByRole("button", { name: "Start shopping", exact: true }).click();
  const tuna = page.getByRole("checkbox", { name: "Tuna can, 10.5 cans", exact: true });
  await expect(tuna).not.toBeChecked();
  expect(api.calls("POST", listPath)).toHaveLength(1);

  const reads = api.calls("GET", listPath).length;
  await tuna.click();
  await expect(tuna).toBeChecked();
  await expect(receipt(page).getByRole("status")).toHaveText(/^1 of \d+ checked$/);
  expect(api.calls("PATCH", itemPath).map((request) => request.body)).toEqual([{ checked: true }]);
  expect(api.calls("GET", listPath)).toHaveLength(reads);
});

test("changes the menu's people count before shopping starts", async ({ page, api }) => {
  await page.goto(screenPath);
  await receipt(page).getByText("Adjust", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "People", exact: true }).fill("101");
  await page.getByRole("button", { name: "Save menu people count" }).click();
  await expect(page.getByText("Enter a whole number from 1 to 100.").first()).toBeVisible();
  expect(api.calls("PATCH", `/menus/${menuId}`)).toEqual([]);

  await page.getByRole("spinbutton", { name: "People", exact: true }).fill("2");
  await page.getByRole("button", { name: "Save menu people count" }).click();
  await expect(page.getByText("People count saved.", { exact: true })).toBeVisible();
  await expect(receipt(page).getByText("For 2 people", { exact: true })).toBeVisible();
  expect(api.calls("PATCH", `/menus/${menuId}`).map((request) => request.body)).toEqual([
    { people_count: 2 },
  ]);
});

test("shows what a saved line could not combine or is approximate", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  await page.goto(screenPath);
  await expect(page.getByRole("checkbox", { name: "Onion, 6 pieces", exact: true })).toBeVisible();
  await expect(receipt(page).getByText("Also 1,050 g, which couldn’t be combined.")).toBeVisible();
  await expect(
    receipt(page).getByText("Add the weight of one piece to the ingredient to combine them."),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Mayonnaise, 2 jars", exact: true }),
  ).toBeVisible();
  await expect(receipt(page).getByTitle("Approximate amount")).toHaveCount(1);
  await expect(receipt(page).getByRole("region", { name: "Pantry", exact: true })).toBeVisible();
});

test("applies the next checklist event and reads after a gap", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  await page.goto(screenPath);
  const tuna = page.getByRole("checkbox", { name: "Tuna can, 11 cans", exact: true });
  await expect(tuna).not.toBeChecked();
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);

  const reads = api.calls("GET", listPath).length;
  const event = structuredClone(contracts.shopping.realtime.events.item_changed);
  api.cable.send(event);
  await expect(tuna).toBeChecked();
  expect(api.calls("GET", listPath)).toHaveLength(reads);

  // Another device checked Milk twice; this device missed version 3.
  const list = api.shoppingLists[menuId];
  const milk = list.items.find((item) => item.name === "Milk")!;
  Object.assign(milk, { checked_at: "2026-12-09T12:00:00.000Z", checked_quantity: "5.04" });
  milk.checked_unit = "l";
  list.version = 4;
  api.cable.send({ ...event, version: 4, item: milk });
  await expect(page.getByRole("checkbox", { name: "Milk, 5.04 l", exact: true })).toBeChecked();
  expect(api.calls("GET", listPath).length).toBeGreaterThan(reads);
});

test("revalidates a visible list with its ETag", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  await page.goto(screenPath);
  await expect(page.getByRole("checkbox", { name: "Onion, 6 pieces", exact: true })).toBeVisible();
  const reads = api.calls("GET", listPath).length;
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect.poll(() => api.calls("GET", listPath).length).toBeGreaterThan(reads);
  expect(api.calls("GET", listPath).slice(-1)[0].headers["if-none-match"]).toBe('"1"');
  await expect(page.getByRole("checkbox", { name: "Onion, 6 pieces", exact: true })).toBeVisible();
});

test("offers to update a stale list and keeps its checks", async ({ page, api }) => {
  const list = startedList();
  const tuna = list.items.find((item) => item.name === "Tuna can")!;
  Object.assign(tuna, {
    checked_at: "2026-12-09T12:00:00.000Z",
    checked_quantity: "11",
    checked_unit: "package",
  });
  api.shoppingLists[menuId] = { ...list, stale: true, version: 2 };
  await page.goto(screenPath);
  await expect(
    page.getByText("The menu or its recipes changed since shopping started.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Update list", exact: true }).click();
  await expect(
    page.getByText("The menu or its recipes changed since shopping started.", { exact: true }),
  ).toHaveCount(0);
  expect(api.calls("POST", `${listPath}/refresh`)).toHaveLength(1);
  // The menu now needs 10.5 cans, fewer than the 11 bought, so Tuna stays checked.
  await expect(
    page.getByRole("checkbox", { name: "Tuna can, 10.5 cans", exact: true }),
  ).toBeChecked();
});

test("explains a failed read and retries it", async ({ page, api }) => {
  const failure = api.override("GET", listPath, contracts.shopping.busy.response);
  await page.goto(screenPath);
  await expect(page.getByRole("alert")).toHaveText("The server is busy. Try again in a moment.");
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(receipt(page).getByRole("button", { name: "Tuna can", exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("reports a check the server did not confirm and retries it", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  api.override("PATCH", itemPath, "abort", 1);
  await page.goto(screenPath);
  await page.getByRole("checkbox", { name: "Tuna can, 11 cans", exact: true }).click();
  await expect(page.getByText("Couldn’t confirm this change.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry check for Tuna can", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Tuna can, 11 cans", exact: true }),
  ).toBeChecked();
  await expect(page.getByText("Couldn’t confirm this change.", { exact: true })).toHaveCount(0);
});
