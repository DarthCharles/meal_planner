import type { Page } from "@playwright/test";

import type { ShoppingList, ShoppingListItem } from "@api/types";

import type { ShoppingListEvent } from "../src/types";
import { advanceShoppingListPoll, expect, openConnectedShoppingList, test } from "./fixtures/app";
import { contracts, ingredientNamed, menuForWeek, menuId, startedList } from "./fixtures/data";

const screenPath = `/menus/${menuId}/shopping-list`;
const listPath = `/menus/${menuId}/shopping_list`;
const ticketPath = contracts.realtime.issueTicket.request.path;
const itemChanged = contracts.shopping.realtime.events.item_changed as Extract<
  ShoppingListEvent,
  { type: "item_changed" }
>;
const itemPath = new RegExp(`^${listPath}/items/`);
const tunaName = "Canned tuna in water";
const tunaLabel = `${tunaName}, 11 cans, Dolores`;
const tunaCheck = (page: Page) => page.getByRole("checkbox", { name: tunaLabel, exact: true });
const milkCheck = (page: Page) =>
  page.getByRole("checkbox", { name: "Milk, 21 cups", exact: true });
const receipt = (page: Page) => page.getByRole("region", { name: "Shopping receipt", exact: true });

/** A saved list holding exactly these lines. */
function listOf(lines: Partial<ShoppingListItem>[]): ShoppingList {
  const list = startedList();
  const blank = list.items[0];
  const items = lines.map((line, index) => ({
    ...blank,
    id: `line-${index}`,
    ingredient_id: `ingredient-${index}`,
    shopping_category: "pantry" as const,
    package_name: null,
    brand: null,
    approximate: false,
    ...line,
  }));
  return { ...list, items };
}
const named = (name_en: string, name_es = name_en) => ({ name_en, name_es });
const bag = { quantity: "1", unit: "package" as const, package_name: "bag" as const };

const switchToSpanish = (page: Page) =>
  page.evaluate(() => {
    localStorage.setItem("comal.locale", "es");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "comal.locale", storageArea: localStorage }),
    );
  });

async function setVisibility(page: Page, visibilityState: "visible" | "hidden") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visibilityState);
}

test("returns to Home, the week page, or Saved Menus according to the entry point", async ({
  page,
  api,
}) => {
  const shoppingList = page.getByRole("link", { name: "Shopping list" });
  const back = page.getByRole("link", { name: "Back to menus" });
  await page.goto("/");
  await shoppingList.click();
  await back.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  const next = menuForWeek("2026-12-14", 100);
  api.menus.push(next);
  await page.goto("/saved-menus");
  const nextWeek = page.getByRole("region", { name: "Next week", exact: true });
  await nextWeek.getByRole("link", { name: "Shopping list" }).click();
  await back.click();
  await expect(page).toHaveURL("/saved-menus");

  await nextWeek.getByRole("link", { name: "Open", exact: true }).click();
  await shoppingList.click();
  await back.click();
  await expect(page).toHaveURL(`/menus/${next.id}`);
  await page.getByRole("link", { name: "Back to Saved Menus" }).click();
  await expect(page).toHaveURL("/saved-menus");
});

test("ignores a return path to a different week", async ({ page }) => {
  await page.goto(screenPath);
  const otherWeek = menuForWeek("2026-12-14", 100);
  await page.evaluate((from) => {
    history.replaceState({ ...history.state, usr: { from } }, "");
  }, `/menus/${otherWeek.id}`);
  await page.reload();
  const back = page.getByRole("link", { name: "Back to menus" });
  await expect(back).toHaveAttribute("href", "/saved-menus");
  await back.click();
  await expect(page).toHaveURL("/saved-menus");
});

test("previews the menu, starts shopping, and keeps a check without reading again", async ({
  page,
  api,
}) => {
  await page.goto(screenPath);
  await expect(receipt(page).getByText("For 3 people", { exact: true })).toBeVisible();
  await expect(receipt(page).getByRole("button", { name: tunaName, exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  await page.getByRole("button", { name: "Start shopping", exact: true }).click();
  const tuna = tunaCheck(page);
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

test("shows one amount per ingredient, as the household buys it", async ({ page, api }) => {
  // What the list shows for each row of the buying rules; the API does the arithmetic.
  const list = listOf([
    { ...named("Rice"), ...bag, brand: "Verde Valle", approximate: true },
    { ...named("Onion"), quantity: "5", unit: "piece", approximate: true },
    { ...named("Lime"), quantity: "6", unit: "piece" },
    { ...named("Milk"), quantity: "2", unit: "package", package_name: "bottle" },
    {
      ...named("Mayonnaise"),
      quantity: "1",
      unit: "package",
      package_name: "jar",
      approximate: true,
    },
    { ...named("Ground beef"), quantity: "1", unit: "kg" },
    { ...named("Quinoa"), ...bag, approximate: true },
    { ...named("Lentils"), quantity: "2", unit: "cup" },
    { ...named("Flour"), quantity: "0.333", unit: "cup" },
  ]);
  api.override("GET", listPath, { status: 200, body: { data: list } });
  await page.goto(screenPath);
  const approximate = "Approximate amount, ";
  for (const label of [
    `Rice, ${approximate}1 bag, Verde Valle`,
    `Onion, ${approximate}5 pieces`,
    "Lime, 6 pieces",
    "Milk, 2 bottles",
    `Mayonnaise, ${approximate}1 jar`,
    "Ground beef, 1 kg",
    `Quinoa, ${approximate}1 bag`,
    "Lentils, 2 cups",
    "Flour, ⅓ cup",
  ]) {
    await expect(page.getByRole("checkbox", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("checkbox")).toHaveCount(9);
  const rice = receipt(page).getByRole("listitem").filter({ hasText: "Rice" });
  await expect(rice).toContainText("≈ Approximate amount 1 bag");
  await expect(rice.getByText("Verde Valle", { exact: true })).toBeVisible();
  await expect(
    receipt(page).getByText("≈ means we used typical weights to add it up.", { exact: true }),
  ).toHaveCount(1);
});

test("leaves the approximate note out when every amount is exact", async ({ page, api }) => {
  api.override("GET", listPath, {
    status: 200,
    body: { data: listOf([{ ...named("Lime"), quantity: "6", unit: "piece" }]) },
  });
  await page.goto(screenPath);
  await expect(page.getByRole("checkbox", { name: "Lime, 6 pieces" })).toBeVisible();
  await expect(receipt(page).getByText("≈", { exact: false })).toHaveCount(0);
});

test("names and sorts lines in the chosen language", async ({ page, api }) => {
  const list = listOf([
    { ...named("Apple", "Manzana"), quantity: "2", unit: "piece" },
    { ...named("Rice", "Arroz"), ...bag, approximate: true },
    { ...named("Zucchini", "Ejote"), quantity: "3", unit: "cup" },
  ]);
  api.override("GET", listPath, { status: 200, body: { data: list } });
  await page.goto(screenPath);
  const names = page
    .getByRole("region", { name: /^(Pantry|Abarrotes)$/ })
    .getByRole("listitem")
    .getByRole("button");
  await expect(names).toHaveText(["Apple", "Rice", "Zucchini"]);

  await switchToSpanish(page);
  await expect(names).toHaveText(["Arroz", "Ejote", "Manzana"]);
  for (const label of [
    "Arroz, Cantidad aproximada, 1 bolsa",
    "Ejote, 3 tazas",
    "Manzana, 2 piezas",
  ]) {
    await expect(page.getByRole("checkbox", { name: label, exact: true })).toBeVisible();
  }
});

test(
  "keeps a long name and its brand readable beside the amount",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const name = "Extra virgin olive oil from the first cold pressing";
    const brand = "Cooperativa La Laguna";
    const list = listOf([{ ...named(name), ...bag, brand, approximate: true }]);
    api.override("GET", listPath, { status: 200, body: { data: list } });
    await page.goto(screenPath);
    const line = receipt(page).getByRole("listitem");
    const title = line.getByRole("button", { name, exact: true });
    await expect(title).toBeVisible();
    await expect(line).toContainText("1 bag");
    const viewport = page.viewportSize()!.width;
    const amount = line.getByText(brand);
    const [titleBox, amountBox] = [await title.boundingBox(), await amount.boundingBox()];
    expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(amountBox!.x);
    expect(amountBox!.x + amountBox!.width).toBeLessThanOrEqual(viewport);
    for (const part of [title, amount]) {
      expect(
        await part.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(0);
    }
  },
);

test("opens the menu's recipes from a shopping line without asking how it is bought", async ({
  page,
  api,
}) => {
  const tuna = ingredientNamed(tunaName);
  const catalogOnlyRecipe = api.meals.find(({ name }) => name === "Lentil soup")!;
  const tunaSalad = api.meals.find(({ name }) => name === "Tuna salad")!;
  catalogOnlyRecipe.ingredients.push(
    structuredClone(tunaSalad.ingredients.find(({ ingredient_id }) => ingredient_id === tuna.id)!),
  );
  const catalog = api.hold("GET", "/ingredients");
  await page.goto(screenPath);
  await receipt(page).getByRole("button", { name: tunaName, exact: true }).click();
  const preview = page.getByRole("dialog", { name: tunaName, exact: true });
  await catalog.reached;
  try {
    await expect(preview.getByRole("status")).toHaveText("Loading shopping list…");
    await expect(preview.getByRole("button", { name: "Tuna salad", exact: true })).toHaveCount(0);
  } finally {
    catalog.release();
  }
  const recipe = preview.getByRole("button", { name: "Tuna salad", exact: true });
  const days = "Every day";
  await expect(recipe.getByText(days, { exact: true })).toBeVisible();
  await expect(recipe).toHaveAccessibleDescription(days);
  await expect(preview.getByRole("button", { name: "Lentil soup", exact: true })).toHaveCount(0);
  await expect(preview.getByText("Pantry", { exact: true })).toBeVisible();
  await expect(preview.getByRole("tab")).toHaveCount(0);
  await expect(preview.getByRole("radio")).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Edit ingredient", exact: true })).toHaveCount(
    0,
  );
  await recipe.click();
  await page
    .getByRole("dialog", { name: "Tuna salad", exact: true })
    .getByRole("button", { name: "Back to meals", exact: true })
    .click();
  await expect(recipe).toBeFocused();
});

test("offers to edit the household's own ingredient from its line", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  await page.goto(screenPath);
  const name = "Salsa verde de la abuela";
  await receipt(page).getByRole("button", { name, exact: true }).click();
  const preview = page.getByRole("dialog", { name, exact: true });
  await expect(preview.getByRole("button", { name: "Edit ingredient", exact: true })).toBeVisible();
});

test("keeps menu recipes available when the shopping ingredient lookup fails or is missing", async ({
  page,
  api,
}) => {
  api.shoppingLists[menuId] = startedList();
  const menu = api.menus.find(({ id }) => id === menuId)!;
  const otherDays = menu.days.filter(({ weekday }) => weekday !== "monday" && weekday !== "friday");
  for (const day of otherDays) {
    day.slots = day.slots.filter(({ meal }) => meal.name !== "Tuna salad");
  }
  const failure = api.override("GET", "/ingredients", contracts.shopping.busy.response);
  await page.goto(screenPath);
  await receipt(page).getByRole("button", { name: tunaName, exact: true }).click();
  const preview = page.getByRole("dialog", { name: tunaName, exact: true });
  const recipe = preview.getByRole("button", { name: "Tuna salad", exact: true });
  await expect(recipe).toBeVisible();
  await expect(recipe.getByText("Mon, Fri", { exact: true })).toBeVisible();
  await expect(preview.getByRole("alert")).toHaveText("The server is busy. Try again in a moment.");
  await expect(preview.getByRole("tab")).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Edit ingredient", exact: true })).toHaveCount(
    0,
  );

  failure.stop();
  api.ingredients.splice(
    api.ingredients.findIndex(({ name_en }) => name_en === tunaName),
    1,
  );
  const retry = preview.getByRole("button", { name: "Try again", exact: true });
  await retry.click();
  await expect(
    preview.getByText("This ingredient has been removed from the recipe library."),
  ).toBeVisible();
  await expect(recipe).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(preview.getByRole("tab")).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Edit ingredient", exact: true })).toHaveCount(
    0,
  );
});

test("connects with one ticket, applies the next checklist event and replaces a read after a gap", async ({
  page,
  api,
}) => {
  await page.clock.install();
  api.shoppingLists[menuId] = startedList();
  await openConnectedShoppingList(page, api);
  await expect(tunaCheck(page)).not.toBeChecked();
  expect(api.cable.tickets()).toEqual([expect.any(String)]);
  expect(api.calls("POST", ticketPath)).toHaveLength(1);
  await expect(page.getByRole("button", { name: /^(Sync checks|Try again)$/ })).toHaveCount(0);

  const reads = api.calls("GET", listPath).length;
  const event = structuredClone(itemChanged);
  api.cable.send(event);
  await expect(tunaCheck(page)).toBeChecked();
  expect(api.calls("GET", listPath)).toHaveLength(reads);

  const hold = api.hold("GET", listPath);
  await advanceShoppingListPoll(page);
  await hold.reached;
  const cancelled = page.waitForEvent("requestfailed", {
    predicate: (request) =>
      request.method() === "GET" && new URL(request.url()).pathname === `/api${listPath}`,
    timeout: 5000,
  });

  // Another device checked Milk twice; this device missed version 3.
  const list = api.shoppingLists[menuId];
  const milk = list.items.find((item) => item.name_en === "Milk")!;
  Object.assign(milk, { checked_at: event.item.checked_at, checked_quantity: "21" });
  milk.checked_unit = "cup";
  list.version = 4;
  api.cable.send({ ...event, version: 4, item: milk });
  await cancelled;
  await expect(page.getByRole("alert")).toHaveCount(0);
  hold.release();
  await expect(milkCheck(page)).toBeChecked();
  expect(api.calls("GET", listPath)).toHaveLength(reads + 2);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("keeps a live check when an older conditional read returns 304", async ({ page, api }) => {
  await page.clock.install();
  api.shoppingLists[menuId] = startedList();
  await openConnectedShoppingList(page, api);
  const hold = api.hold("GET", listPath);
  await advanceShoppingListPoll(page);
  await hold.reached;
  expect(api.calls("GET", listPath).slice(-1)[0].headers["if-none-match"]).toBe('"1"');
  api.override("GET", listPath, { status: 304 }, 1);

  api.cable.send(structuredClone(itemChanged));
  await expect(tunaCheck(page)).toBeChecked();
  const response = page.waitForResponse(
    (reply) => new URL(reply.url()).pathname === `/api${listPath}` && reply.status() === 304,
  );
  hold.release();
  await response;
  await page.clock.runFor(100);
  await expect(tunaCheck(page)).toBeChecked();
});

test("closes while hidden and returns with a fresh ticket and a conditional read", async ({
  page,
  api,
}) => {
  await page.clock.install();
  api.shoppingLists[menuId] = startedList();
  await openConnectedShoppingList(page, api);
  await expect(tunaCheck(page)).not.toBeChecked();

  await setVisibility(page, "hidden");
  await expect.poll(() => api.cable.subscriptions()).toEqual([]);
  const reads = api.calls("GET", listPath).length;
  const [firstTicket] = api.cable.tickets();
  await page.clock.fastForward(60_000);
  expect(api.calls("POST", ticketPath)).toHaveLength(1);
  expect(api.calls("GET", listPath)).toHaveLength(reads);

  await setVisibility(page, "visible");
  await expect.poll(() => api.calls("GET", listPath).length).toBeGreaterThan(reads);
  expect(api.calls("GET", listPath)[reads].headers["if-none-match"]).toBe('"1"');
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
  expect(api.cable.tickets()).toEqual([firstTicket, expect.any(String)]);
  expect(new Set(api.cable.tickets()).size).toBe(2);
});

test("reconnects with a new ticket, reads missed checks and receives events again", async ({
  page,
  api,
}) => {
  await page.clock.install();
  const list = startedList();
  api.shoppingLists[menuId] = list;
  await openConnectedShoppingList(page, api);
  await expect(tunaCheck(page)).not.toBeChecked();

  const event = structuredClone(itemChanged);
  list.items[list.items.findIndex(({ id }) => id === event.item.id)] = event.item;
  list.version = event.version;
  const reads = api.calls("GET", listPath).length;
  const hold = api.hold("POST", ticketPath);
  const failure = api.override("GET", listPath, contracts.shopping.busy.response);
  await api.cable.disconnect();
  await page.clock.fastForward(1000);
  await hold.reached;
  expect(api.cable.subscriptions()).toEqual([]);
  expect(api.calls("GET", listPath)).toHaveLength(reads);
  await expect(page.getByRole("alert")).toHaveCount(0);

  failure.stop();
  hold.release();
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
  await expect(tunaCheck(page)).toBeChecked();
  expect(api.calls("POST", ticketPath)).toHaveLength(2);
  expect(api.cable.tickets()).toEqual([expect.any(String), expect.any(String)]);
  expect(new Set(api.cable.tickets()).size).toBe(2);

  const milk = list.items.find(({ name_en }) => name_en === "Milk")!;
  api.cable.send({
    ...event,
    version: list.version + 1,
    item: {
      ...milk,
      checked_at: event.item.checked_at,
      checked_quantity: "21",
      checked_unit: "cup",
    },
  });
  await expect(milkCheck(page)).toBeChecked();
});

test("polls after 60 seconds when tickets fail silently", async ({ page, api }) => {
  await page.clock.install();
  const list = startedList();
  api.shoppingLists[menuId] = list;
  api.override("POST", ticketPath, contracts.shopping.busy.response);
  await page.goto(screenPath);
  await expect(tunaCheck(page)).not.toBeChecked();
  await expect.poll(() => api.calls("POST", ticketPath).length).toBeGreaterThan(0);
  list.items[list.items.findIndex(({ id }) => id === itemChanged.item.id)] = structuredClone(
    itemChanged.item,
  );
  list.version = itemChanged.version;

  await page.clock.fastForward(60_000);
  await expect(tunaCheck(page)).toBeChecked();
  expect(api.cable.tickets()).toEqual([]);
  expect(api.calls("GET", listPath).slice(-1)[0]?.headers["if-none-match"]).toBe('"1"');
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("polls after 60 seconds while the original socket is still connected", async ({
  page,
  api,
}) => {
  await page.clock.install();
  const list = startedList();
  api.shoppingLists[menuId] = list;
  await openConnectedShoppingList(page, api);
  const reads = api.calls("GET", listPath).length;
  const tickets = api.cable.tickets();
  list.items[list.items.findIndex(({ id }) => id === itemChanged.item.id)] = structuredClone(
    itemChanged.item,
  );
  list.version = itemChanged.version;

  await advanceShoppingListPoll(page);
  await expect(tunaCheck(page)).toBeChecked();
  expect(api.calls("GET", listPath)).toHaveLength(reads + 1);
  expect(api.calls("GET", listPath)[reads].headers["if-none-match"]).toBe('"1"');
  expect(api.calls("POST", ticketPath)).toHaveLength(1);
  expect(api.cable.tickets()).toEqual(tickets);
  expect(api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
});

test("backs off after unauthorized disconnects and retries with fresh tickets", async ({
  page,
  api,
}) => {
  await page.clock.install();
  const requestTimes: number[] = [];
  await page.exposeFunction("recordTicketRequest", (time: number) => requestTimes.push(time));
  await page.addInitScript((path) => {
    const fetch = window.fetch.bind(window);
    const { recordTicketRequest } = window as typeof window & {
      recordTicketRequest: (time: number) => Promise<void>;
    };
    window.fetch = (input, options) => {
      if (typeof input === "string" && new URL(input, window.location.origin).pathname === path) {
        void recordTicketRequest(performance.now());
      }
      return fetch(input, options);
    };
  }, `/api${ticketPath}`);
  const hold = api.hold("POST", ticketPath);
  let invalid = 0;
  api.override(
    "POST",
    ticketPath,
    () => ({
      ...contracts.realtime.issueTicket.response,
      body: { data: { ticket: `unissued-${++invalid}`, expires_at: "2026-12-09T12:00:30.000Z" } },
    }),
    3,
  );
  await page.goto(screenPath);
  await hold.reached;
  const time = new Date("2026-12-09T12:00:00Z");
  await page.clock.setSystemTime(time);
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  hold.release();
  await expect.poll(() => api.cable.tickets()).toEqual(["unissued-1"]);

  for (const [index, delay] of [1000, 2000, 4000].entries()) {
    await page.clock.runFor(delay);
    await expect.poll(() => api.cable.tickets().length).toBe(index + 2);
    const elapsed = requestTimes[index + 1] - requestTimes[index];
    expect(elapsed).toBeGreaterThanOrEqual(delay * 0.8);
  }
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
  expect(api.calls("POST", ticketPath)).toHaveLength(4);
  expect(new Set(api.cable.tickets()).size).toBe(4);
});

test("aborts a pending ticket when leaving the list and never opens its socket", async ({
  page,
  api,
}) => {
  await page.clock.install();
  const hold = api.hold("POST", ticketPath);
  await page.goto(screenPath);
  await hold.reached;
  const aborted = page.waitForEvent(
    "requestfailed",
    (request) => new URL(request.url()).pathname === `/api${ticketPath}`,
  );
  await page.getByRole("link", { name: "Back to menus" }).click();
  await expect(page).toHaveURL("/saved-menus");
  await aborted;
  hold.release();

  await page.clock.fastForward(60_000);
  expect(api.calls("POST", ticketPath)).toHaveLength(1);
  expect(api.cable.tickets()).toEqual([]);
});

test("offers to update a stale list and keeps its checks", async ({ page, api }) => {
  const list = startedList();
  const tuna = list.items.find((item) => item.name_en === tunaName)!;
  Object.assign(tuna, {
    checked_at: "2026-12-09T12:00:00.000Z",
    checked_quantity: "11",
    checked_unit: "package",
  });
  api.shoppingLists[menuId] = list;
  api.menus.find(({ id }) => id === menuId)!.people_count = 2;
  await page.goto(screenPath);
  await expect(
    page.getByText("Something changed since you started shopping.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Update list", exact: true }).click();
  await expect(
    page.getByText("Something changed since you started shopping.", { exact: true }),
  ).toHaveCount(0);
  expect(api.calls("POST", `${listPath}/refresh`)).toHaveLength(1);
  // Two people need fewer cans than the 11 bought, so the tuna stays checked.
  await expect(
    page.getByRole("checkbox", { name: `${tunaName}, 7 cans, Dolores`, exact: true }),
  ).toBeChecked();
});

test("explains a failed first load and retries it", async ({ page, api }) => {
  const ticket = api.hold("POST", ticketPath);
  const failure = api.override("GET", listPath, contracts.shopping.busy.response);
  await page.goto(screenPath);
  await expect(page.getByRole("alert")).toHaveText("The server is busy. Try again in a moment.");
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(receipt(page).getByRole("button", { name: tunaName, exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  ticket.release();
});

test("keeps Try again visible during a saved-list retry and hides it after success", async ({
  page,
  api,
}) => {
  await page.clock.install();
  api.shoppingLists[menuId] = startedList();
  await openConnectedShoppingList(page, api);
  api.override("GET", listPath, contracts.shopping.busy.response, 1);
  await advanceShoppingListPoll(page);

  const retry = page.getByRole("button", { name: "Try again", exact: true });
  await expect(page.getByRole("alert")).toHaveText("The server is busy. Try again in a moment.");
  await expect(
    page.getByText("Showing the last confirmed checklist.", { exact: false }),
  ).toBeVisible();
  await expect(tunaCheck(page)).toBeVisible();
  const hold = api.hold("GET", listPath);
  await retry.click();
  await hold.reached;
  await expect(retry).toBeVisible();
  await expect(retry).toBeDisabled();
  hold.release();

  await expect(retry).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(tunaCheck(page)).toBeVisible();
});

test("says a check made offline was not confirmed and retries it", async ({ page, api }) => {
  api.shoppingLists[menuId] = startedList();
  api.override("PATCH", itemPath, "abort", 1);
  await page.goto(screenPath);
  await expect(tunaCheck(page)).toBeVisible();
  // The abort stands for the lost connection: mocked requests are answered even while offline.
  await page.context().setOffline(true);
  await tunaCheck(page).click();
  await expect(page.getByText("Couldn’t confirm this change.", { exact: true })).toBeVisible();
  await expect(tunaCheck(page)).not.toBeChecked();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: `Retry check for ${tunaName}`, exact: true }).click();
  await expect(tunaCheck(page)).toBeChecked();
  await expect(page.getByText("Couldn’t confirm this change.", { exact: true })).toHaveCount(0);
});
