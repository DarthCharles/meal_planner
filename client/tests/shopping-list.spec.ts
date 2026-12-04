import type { Page, WebSocketRoute } from "@playwright/test";

import sharedShoppingContract from "../../docs/fixtures/shared-shopping-list.json" with { type: "json" };
import {
  cancelEditor,
  editorScreen,
  expect,
  finishIngredientSave,
  navigateTo,
  openEditorFromIndex,
  test,
} from "./fixtures/app";
import { copyScheduledDay } from "./fixtures/data";

const sharedPath = "/menus/1/shared_shopping_list";

async function startShopping(page: Page) {
  await page.getByRole("button", { name: "Start shopping", exact: true }).click();
  await expect(page.getByRole("button", { name: /^(Start|Starting) shopping/ })).toHaveCount(0);
}

type CableCommand = { command: string; identifier: string };

async function mockShoppingCable(page: Page) {
  type Connection = { socket: WebSocketRoute; commands: CableCommand[]; closed: boolean };
  const connections: Connection[] = [];
  await page.routeWebSocket(
    `ws://127.0.0.1:4174${sharedShoppingContract.realtime.path}`,
    (socket) => {
      expect(socket.protocols()).toContain("actioncable-v1-json");
      const connection: Connection = { socket, commands: [], closed: false };
      connections.push(connection);
      socket.onMessage((data) => connection.commands.push(JSON.parse(data.toString())));
      socket.onClose(() => {
        connection.closed = true;
      });
      socket.send(JSON.stringify({ type: "welcome" }));
    },
  );
  return connections;
}

async function setVisibility(page: Page, visibilityState: "visible" | "hidden") {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  }, visibilityState);
}

test("coalesces Cable signals during the first read and opens a remotely started list", async ({
  page,
  api,
}) => {
  const { subscription, event } = sharedShoppingContract.realtime;
  const menuId = subscription.menu_id;
  const path = `/menus/${menuId}/shared_shopping_list`;
  const identifier = JSON.stringify(subscription);
  api.menus[0].id = menuId;
  api.shoppingLists[menuId] = { ...api.shoppingLists[1], menu_id: menuId };
  const connections = await mockShoppingCable(page);
  let release!: () => void;
  api.readBarriers[path] = new Promise<void>((resolve) => {
    release = resolve;
  });
  let initialReads: number;

  try {
    await page.goto(`/menus/${menuId}/shopping-list`);
    await expect
      .poll(() => connections[0]?.commands[0])
      .toEqual({
        command: "subscribe",
        identifier,
      });
    await expect.poll(() => api.reads[path] ?? 0).toBeGreaterThan(0);
    // Strict Mode can abort an initial request before the active read starts.
    initialReads = api.reads[path];
    const { socket } = connections[0];
    socket.send(JSON.stringify({ type: "confirm_subscription", identifier }));
    const live = api.shoppingLists[menuId];
    api.sharedShoppingLists[menuId] = {
      ...live,
      id: 6,
      items: live.items.map((item, index) => ({ ...item, id: 91 + index, checked_at: null })),
    };
    socket.send(JSON.stringify({ identifier, message: event }));
    socket.send(JSON.stringify({ identifier, message: event }));
    await expect(page.getByRole("status")).toHaveText("Loading shopping list…");
    expect(api.reads[path]).toBe(initialReads);
  } finally {
    release();
  }

  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  await expect(egg).toBeVisible();
  await expect(egg).not.toBeChecked();
  expect(api.reads[path]).toBe(initialReads + 1);
  expect(api.shoppingStarts).toEqual([]);

  const savedEgg = api.sharedShoppingLists[menuId].items.find((item) => item.name === "Egg")!;
  savedEgg.checked_at = sharedShoppingContract.check.response.body.data.checked_at;
  connections[0].socket.send(JSON.stringify({ identifier, message: event }));
  await expect(egg).toBeChecked();
  await expect(page.getByRole("status")).toHaveText("1 of 2 checked");
});

test("resubscribes on reconnect and clears a replaced menu after a subscription rejection", async ({
  page,
  api,
}) => {
  await page.clock.install({ time: new Date("2026-10-21T12:00:00Z") });
  const connections = await mockShoppingCable(page);
  const identifier = JSON.stringify({
    ...sharedShoppingContract.realtime.subscription,
    menu_id: 1,
  });
  const command = { command: "subscribe", identifier };
  await page.goto("/menus/1/shopping-list");
  await expect.poll(() => connections[0]?.commands[0]).toEqual(command);
  connections[0].socket.send(JSON.stringify({ type: "confirm_subscription", identifier }));
  await startShopping(page);

  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Español", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Sincronizar marcas" })).toBeEnabled();
  expect(connections).toHaveLength(1);
  expect(connections[0].commands.every((entry) => entry.command === "subscribe")).toBe(true);

  await connections[0].socket.close();
  const savedEgg = api.sharedShoppingLists[1].items.find((item) => item.name === "Egg")!;
  savedEgg.checked_at = sharedShoppingContract.check.response.body.data.checked_at;
  await page.clock.fastForward(15_000);
  await expect.poll(() => connections[1]?.commands[0]).toEqual(command);
  connections[1].socket.send(JSON.stringify({ type: "confirm_subscription", identifier }));
  await expect(page.getByRole("checkbox", { name: /^Egg/ })).toBeChecked();
  await expect(page.getByRole("status")).toHaveText("1 de 2 marcados");

  await connections[1].socket.close();
  api.menus = [];
  await page.clock.fastForward(15_000);
  await expect.poll(() => connections[2]?.commands[0]).toEqual(command);
  connections[2].socket.send(JSON.stringify({ type: "reject_subscription", identifier }));
  await expect(page.getByRole("alert")).toHaveText("Este menú ya no está disponible.");
  await expect(page.getByRole("region", { name: "Ticket de compra" })).toHaveCount(0);
  await expect.poll(() => connections[2].closed).toBe(true);
  const reads = api.reads[sharedPath];
  await page.clock.fastForward(30_000);
  expect(api.reads[sharedPath]).toBe(reads);
});

test("recovers a missed event by polling, foregrounding, and syncing on demand", async ({
  page,
  api,
}) => {
  // The fixture's fixed date keeps Cable healthy while its reconciliation timers advance.
  const connections = await mockShoppingCable(page);
  const identifier = JSON.stringify({
    ...sharedShoppingContract.realtime.subscription,
    menu_id: 1,
  });
  await page.goto("/menus/1/shopping-list");
  await expect.poll(() => connections[0]?.commands[0]?.command).toBe("subscribe");
  connections[0].socket.send(JSON.stringify({ type: "confirm_subscription", identifier }));
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const sync = page.getByRole("button", { name: "Sync checks", exact: true });
  const checkedAt = sharedShoppingContract.check.response.body.data.checked_at;
  const savedEgg = api.sharedShoppingLists[1].items.find((item) => item.name === "Egg")!;

  savedEgg.checked_at = checkedAt;
  await page.clock.fastForward(30_000);
  await expect(egg).toBeChecked();

  await setVisibility(page, "hidden");
  const reads = api.reads[sharedPath];
  savedEgg.checked_at = null;
  await page.clock.fastForward(60_000);
  await expect(egg).toBeChecked();
  expect(api.reads[sharedPath]).toBe(reads);
  await setVisibility(page, "visible");
  await expect(egg).not.toBeChecked();
  await expect(sync).toBeEnabled();

  savedEgg.checked_at = checkedAt;
  let release!: () => void;
  api.readBarriers[sharedPath] = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await sync.click();
    await expect.poll(() => api.reads[sharedPath]).toBe(reads + 2);
    await page.clock.fastForward(30_000);
    await expect(sync).toBeDisabled();
  } finally {
    release();
  }
  await expect(egg).toBeChecked();
  await expect(sync).toBeEnabled();
  expect(api.reads[sharedPath]).toBe(reads + 2);

  const connection = connections[0];
  let releaseObsoleteRead!: () => void;
  api.readBarriers[sharedPath] = new Promise<void>((resolve) => {
    releaseObsoleteRead = resolve;
  });
  try {
    await sync.click();
    await expect.poll(() => api.reads[sharedPath]).toBe(reads + 3);
    connection.socket.send(
      JSON.stringify({
        identifier,
        message: { ...sharedShoppingContract.realtime.event, menu_id: 1 },
      }),
    );
    await page.getByRole("link", { name: "Back to menus", exact: true }).click();
    await expect(page).toHaveURL("/saved-menus");
    await expect
      .poll(() => connection.commands)
      .toContainEqual({
        command: "unsubscribe",
        identifier,
      });
    await expect.poll(() => connection.closed).toBe(true);
  } finally {
    releaseObsoleteRead();
  }
  await page.clock.fastForward(30_000);
  expect(api.reads[sharedPath]).toBe(reads + 3);
});

test("starts a fixed checklist, saves check and uncheck by item id, and reloads it", async ({
  page,
  api,
}) => {
  await page.addInitScript(() => {
    const legacyCheck = JSON.stringify([1, "piece", "12.0", null, null, null, null, false]);
    localStorage.setItem("comal.shopping-checks.v2.1", JSON.stringify([legacyCheck]));
  });
  await page.goto("/menus/1/shopping-list");
  const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await expect(receipt.getByRole("checkbox")).toHaveCount(0);
  await expect(receipt.getByText("For 4 people", { exact: true })).toBeVisible();
  await startShopping(page);
  const egg = receipt.getByRole("checkbox", { name: "Egg, 12 pieces", exact: true });
  const tomato = receipt.getByRole("checkbox", { name: /^Tomato/ });
  const saved = api.sharedShoppingLists[1];
  const savedEgg = saved.items.find((item) => item.name === "Egg")!;
  await expect(egg).not.toBeChecked();
  const uncheckedFill = await egg.evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(receipt.getByRole("button", { name: "Adjust" })).toHaveCount(0);
  await egg.check();
  await expect(receipt.getByRole("status")).toHaveText("1 of 2 checked");
  await expect(tomato).not.toBeChecked();
  await expect(egg).toBeEnabled();
  await expect(egg).not.toHaveCSS("background-color", uncheckedFill);
  expect(api.shoppingChecks).toEqual([{ menuId: 1, itemId: savedEgg.id, body: { checked: true } }]);

  api.shoppingLists[1].people_count = 6;
  api.shoppingLists[1].items[0].quantity = "18";
  const liveReads = api.reads["/menus/1/shopping_list"];
  await page.reload();
  await expect(egg).toBeChecked();
  await expect(receipt.getByText("For 4 people", { exact: true })).toBeVisible();
  expect(api.reads["/menus/1/shopping_list"]).toBe(liveReads);
  expect(api.shoppingStarts).toEqual([1]);
  await egg.press("Space");
  await expect(egg).toBeEnabled();
  await expect(egg).not.toBeChecked();
  await expect(egg).toHaveCSS("background-color", uncheckedFill);
  expect(api.shoppingChecks[1]).toEqual({
    menuId: 1,
    itemId: savedEgg.id,
    body: { checked: false },
  });
  await page.reload();
  await expect(egg).toBeVisible();
  await expect(egg).not.toBeChecked();
});

test("treats a malformed shared response as an error and retries before previewing", async ({
  page,
  api,
}) => {
  let malformed = true;
  await page.route(`http://127.0.0.1:4174${sharedPath}`, async (route) => {
    if (!malformed || route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    await route.fulfill({
      json: {},
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/menus/1/shopping-list");
  await expect(page.getByRole("alert")).toHaveText(
    "The shopping list could not be read. Please try again.",
  );
  await expect(page.getByRole("region", { name: "Shopping receipt" })).toHaveCount(0);
  expect(api.reads["/menus/1/shopping_list"]).toBeUndefined();
  malformed = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("button", { name: "Start shopping" })).toBeEnabled();
});

test("ignores a delayed PATCH response and confirms both rows with fresh reads", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const tomato = page.getByRole("checkbox", { name: /^Tomato/ });
  const savedEgg = api.sharedShoppingLists[1].items.find((item) => item.name === "Egg")!;
  let release!: () => void;
  api.shoppingCheckBarriers[savedEgg.id] = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await egg.check();
    await expect(egg).toBeDisabled();
    await expect.poll(() => savedEgg.checked_at).not.toBeNull();
    // Another shopper's later uncheck is already visible to the server.
    savedEgg.checked_at = null;
    const reads = api.reads[sharedPath];
    await tomato.check();
    await expect(tomato).toBeEnabled();
    expect(api.reads[sharedPath]).toBe(reads + 1);
    await expect(egg).toBeChecked();
  } finally {
    release();
  }
  await expect(egg).toBeEnabled();
  await expect(egg).not.toBeChecked();
  await expect(tomato).toBeChecked();
});

test("queues a follow-up GET when another check is acknowledged during a read", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const tomato = page.getByRole("checkbox", { name: /^Tomato/ });
  const reads = api.reads[sharedPath];
  let release!: () => void;
  api.readBarriers[sharedPath] = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await egg.check();
    await expect.poll(() => api.reads[sharedPath]).toBe(reads + 1);
    const tomatoPatch = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().includes(sharedPath) &&
        response.ok(),
    );
    await tomato.check();
    await (await tomatoPatch).finished();
    await expect(tomato).toBeDisabled();
    expect(api.reads[sharedPath]).toBe(reads + 1);
  } finally {
    release();
  }
  await expect(egg).toBeEnabled();
  await expect(tomato).toBeEnabled();
  await expect(tomato).toBeChecked();
  expect(api.reads[sharedPath]).toBe(reads + 2);
});

test("keeps an offline tap unsaved until the shopper retries", async ({ page, context, api }) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const retry = page.getByRole("button", { name: "Retry check for Egg" });
  await context.setOffline(true);
  try {
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await egg.click();
    await expect(retry).toBeVisible();
    await expect(egg).not.toBeChecked();
    expect(api.shoppingChecks).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
  await expect(retry).toBeVisible();
  expect(api.shoppingChecks).toEqual([]);
  await retry.click();
  await expect(egg).toBeChecked();
  await expect(egg).toBeEnabled();
  expect(api.shoppingChecks).toHaveLength(1);
});

test("retries the read after a lost PATCH response without repeating a committed write", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const savedEgg = api.sharedShoppingLists[1].items.find((item) => item.name === "Egg")!;
  api.droppedShoppingChecks.add(savedEgg.id);
  await egg.click();
  const retry = page.getByRole("button", { name: "Retry check for Egg" });
  await expect(retry).toBeVisible();
  await expect(egg).not.toBeChecked();
  const reads = api.reads[sharedPath];
  await retry.click();
  await expect(egg).toBeEnabled();
  await expect(egg).toBeChecked();
  expect(api.reads[sharedPath]).toBe(reads + 1);
  expect(api.shoppingChecks).toHaveLength(1);
});

test("keeps the last confirmed receipt when the read after a successful write fails", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  api.readErrors[sharedPath] = "Could not load saved checks";
  await egg.click();
  await expect(page.getByText(/Showing the last confirmed checklist/)).toBeVisible();
  await expect(egg).toBeEnabled();
  await expect(egg).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Retry check for Egg" })).toHaveCount(0);

  delete api.readErrors[sharedPath];
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(egg).toBeChecked();
  expect(api.shoppingChecks).toHaveLength(1);
});

test("returns to the preview if the saved list is gone and hides it if the menu was replaced", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  delete api.sharedShoppingLists[1];
  await egg.click();
  await expect(page.getByRole("button", { name: "Start shopping" })).toBeEnabled();
  await expect(egg).toHaveCount(0);
  await startShopping(page);
  api.menus = [];
  await egg.click();
  await expect(page.getByRole("alert")).toHaveText("This menu is no longer available.");
  await expect(page.getByRole("region", { name: "Shopping receipt" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to menus" }).click();
  await expect(page).toHaveURL("/saved-menus");
});

test("reports a removed purchase and reads the remaining saved items", async ({ page, api }) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  const egg = page.getByRole("checkbox", { name: /^Egg/ });
  const saved = api.sharedShoppingLists[1];
  saved.items = saved.items.filter((item) => item.name !== "Egg");
  await egg.click();
  await expect(page.getByText(/A purchase changed/)).toBeVisible();
  await expect(egg).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^Tomato/ })).toBeEnabled();
});

test("keeps a deleted library ingredient on the saved receipt with current recipe usage", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await startShopping(page);
  // Tomato is on the receipt but absent from the menu's current recipes.
  api.ingredients = api.ingredients.filter((ingredient) => ingredient.name !== "Tomato");
  await page.getByRole("button", { name: "Tomato", exact: true }).click();
  const usage = page.getByRole("dialog", { name: "Meals with Tomato", exact: true });
  await expect(
    usage.getByText("This ingredient has been removed from the recipe library."),
  ).toBeVisible();
  await expect(usage.getByRole("button", { name: "Edit ingredient" })).toHaveCount(0);
  await usage.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /^Tomato/ })).toBeVisible();
});

test("opens a dedicated receipt page and returns to the originating menu", async ({
  page,
  api,
}) => {
  await page.goto("/");
  const open = page.getByRole("link", { name: "Shopping list", exact: true });
  await expect(open).toBeVisible();
  expect(api.reads["/menus/1/shopping_list"] ?? 0).toBe(0);
  await open.click();
  await expect(page).toHaveURL("/menus/1/shopping-list");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
  const people = receipt.getByRole("spinbutton", { name: "People", exact: true });
  const adjust = receipt.getByRole("button", { name: "Adjust", exact: true });
  await expect(people).toBeHidden();
  await adjust.press("Enter");
  await expect(people).toHaveValue("4");
  await people.fill("6");
  await adjust.press("Space");
  await expect(people).toBeHidden();
  await adjust.press("Enter");
  await expect(people).toHaveValue("6");
  await page.getByRole("link", { name: "Back to menus", exact: true }).click();
  await expect(page).toHaveURL("/");
  api.menus.push({
    ...api.menus[0],
    id: 2,
    from: "2026-10-12T00:00:00Z",
    to: "2026-10-18T23:59:59Z",
  });
  api.shoppingLists[2] = { ...api.shoppingLists[1], menu_id: 2 };
  await page.goto("/saved-menus");
  const selected = page
    .getByRole("navigation", { name: "Saved weeks" })
    .getByRole("button", { name: /Oct 12/ });
  await selected.click();
  await open.click();
  await expect(page).toHaveURL("/menus/2/shopping-list");
  await expect(receipt).toBeVisible();
  await page.getByRole("link", { name: "Back to menus", exact: true }).click();
  await expect(page).toHaveURL("/saved-menus");
  await expect(selected).toHaveAttribute("aria-current", "true");
});

test("orders categories and keeps the receipt free of conversion details", async ({
  page,
  api,
}) => {
  const base = api.shoppingLists[1].items[0];
  api.shoppingLists[1].items = [
    {
      ...base,
      ingredient_id: 30,
      name: "Zucchini",
      shopping_category: "produce",
      quantity: "2",
      unit: "piece",
    },
    {
      ...base,
      ingredient_id: 31,
      name: "Apple",
      shopping_category: "produce",
      quantity: "250.5",
      unit: "g",
    },
    {
      ...base,
      ingredient_id: 32,
      name: "Mayonnaise",
      shopping_category: "pantry",
      quantity: null,
      unit: null,
      status: "unquantified",
      required_quantity: null,
      required_unit: null,
    },
  ];
  api.shoppingLists[1].meals_without_ingredients = [{ id: 2, name: "Recipe without ingredients" }];
  await page.goto("/menus/1/shopping-list");
  const produce = page.getByRole("region", { name: "Fruit & vegetables", exact: true });
  await expect(produce.getByRole("listitem")).toContainText(["Apple", "Zucchini"]);
  await expect(produce.getByText("2 pieces", { exact: true })).toBeVisible();
  await expect(produce.getByText("250.5 g", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mayonnaise", exact: true })).toBeVisible();
  await expect(page.getByText("Recipe without ingredients", { exact: true })).toBeVisible();
  await expect(page.getByText("Calculation details", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Complete reference/ })).toHaveCount(0);
  await expect(page.getByText("Approximate quantity", { exact: true })).toHaveCount(0);
});

test("shows and checks a calculated can of tuna", async ({ page, api }) => {
  api.ingredients.push({ id: 3, name: "Tuna", shopping_category: "pantry" });
  api.shoppingLists[1].items = [
    {
      ...api.shoppingLists[1].items[0],
      ingredient_id: 3,
      name: "Tuna",
      shopping_category: "pantry",
      quantity: "1",
      unit: "can",
      status: "calculated",
      required_quantity: "1.0",
      required_unit: "can",
    },
  ];
  await page.goto("/menus/1/shopping-list");
  const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await expect(receipt.getByText("1 can", { exact: true })).toBeVisible();
  await startShopping(page);
  const item = receipt.getByRole("checkbox", { name: "Tuna, 1 can", exact: true });
  await item.check();
  await expect(item).toBeEnabled();
  await page.reload();
  await expect(item).toBeChecked();
});

test("shows loading, retry, and a genuine empty list", async ({ page, api }) => {
  let release!: () => void;
  api.readBarriers[sharedPath] = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.readErrors[sharedPath] = "Shopping list unavailable";
  await page.goto("/menus/1/shopping-list");
  await expect(page.getByRole("status")).toHaveText("Loading shopping list…");
  await expect(page.getByText("There are no ingredients in this menu yet.")).toHaveCount(0);
  expect(api.reads["/menus/1/shopping_list"]).toBeUndefined();
  release();
  await expect(page.getByRole("alert")).toHaveText("Shopping list unavailable");
  delete api.readErrors[sharedPath];
  api.shoppingLists[1].items = [];
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("There are no ingredients in this menu yet.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(0);
});

test("uses the selected saved menu and handles a missing menu", async ({ page, api }) => {
  api.menus = [{ ...api.menus[0], id: 22 }];
  api.shoppingLists[22] = { ...api.shoppingLists[1], menu_id: 22 };
  await page.goto("/saved-menus");
  await page.getByRole("link", { name: "Shopping list", exact: true }).click();
  await expect(page).toHaveURL("/menus/22/shopping-list");
  await expect(page.getByRole("button", { name: "Start shopping" })).toBeVisible();
  api.menus = [];
  await page.reload();
  await expect(page.getByRole("alert")).toHaveText("This menu is no longer available.");
  await expect(page.getByRole("link", { name: "Back to menus" })).toBeVisible();
  expect(api.reads["/menus/1/shopping_list"] ?? 0).toBe(0);
});

test("edits category codes and refreshes the list after returning", async ({ page, api }) => {
  api.ingredients[0].shopping_category = "dairy_eggs";
  await page.goto("/menus/1/shopping-list");
  await expect(page.getByRole("region", { name: "Dairy & eggs", exact: true })).toBeVisible();
  await navigateTo(page, "My Ingredients");
  await openEditorFromIndex(page, "Egg", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  await dialog.getByRole("combobox", { name: "Shopping category", exact: true }).click();
  await dialog.getByRole("option", { name: "Frozen foods", exact: true }).click();
  await dialog.getByRole("button", { name: "Save ingredient", exact: true }).click();
  await finishIngredientSave(page);
  await expect(dialog).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  expect(api.ingredientSaves[0].body).toEqual({ name: "Egg", shopping_category: "frozen" });
  await navigateTo(page, "My menu");
  await page.getByRole("link", { name: "Shopping list", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Frozen foods", exact: true })
      .getByText("Egg", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Dairy & eggs", exact: true })).toHaveCount(0);
});

test("translates category headings and editing labels without changing codes or ingredient names", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await expect(
    page.getByRole("heading", { name: "Fruit & vegetables", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Español", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Lista de compras", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Frutas y verduras", exact: true })).toBeVisible();
  await expect(page.getByText("Tomato", { exact: true })).toBeVisible();
  await page.goto("/ingredients");
  await openEditorFromIndex(page, "Egg", "Editar ingrediente");
  const dialog = page.getByRole("region", { name: "Editar ingrediente", exact: true });
  await dialog.getByRole("combobox", { name: "Categoría de compra", exact: true }).click();
  await dialog.getByRole("option", { name: "Carnes", exact: true }).click();
  await dialog.getByRole("button", { name: "Guardar ingrediente", exact: true }).click();
  await finishIngredientSave(page);
  await expect(dialog).toHaveCount(0);
  expect(api.ingredientSaves[0].body.shopping_category).toBe("meat");
});

test("waits for category reference data and retries without exposing an editable draft", async ({
  page,
  api,
}) => {
  let release!: () => void;
  api.readBarriers["/shopping_categories"] = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.readErrors["/shopping_categories"] = "Categories unavailable";
  await page.goto("/ingredients");
  expect(api.reads["/shopping_categories"] ?? 0).toBe(0);
  await openEditorFromIndex(page, "Egg", "Edit ingredient");
  const dialog = page.getByRole("region", { name: "Edit ingredient", exact: true });
  await expect(dialog.getByRole("status")).toHaveText("Loading shopping categories…");
  await expect(dialog.getByRole("textbox", { name: "Ingredient name" })).toHaveCount(0);
  release();
  await expect(dialog.getByRole("alert")).toHaveText("Categories unavailable");
  delete api.readErrors["/shopping_categories"];
  await dialog.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(dialog.getByRole("textbox", { name: "Ingredient name" })).toHaveValue("Egg");
  await expect(dialog.getByRole("combobox", { name: "Shopping category" })).toContainText(
    "Uncategorized",
  );
});

test("edits a recipe from a single preview and restores the people draft", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  const ticket = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await ticket.getByText("Adjust", { exact: true }).click();
  await ticket.getByRole("spinbutton", { name: "People", exact: true }).fill("6");
  await ticket.getByRole("button", { name: "Egg", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Huevos a la mexicana", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByRole("dialog").getByRole("button", { name: "Edit meal", exact: true }).click();
  await expect(page).toHaveURL("/meals/1/edit");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await editorScreen(page).getByLabel("Meal name", { exact: true }).fill("Updated breakfast");
  await editorScreen(page).getByRole("button", { name: "Update meal", exact: true }).click();
  const detail = page.getByRole("dialog", { name: "Updated breakfast", exact: true });
  await expect(detail).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await detail.getByRole("button", { name: "Back to meals", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Updated breakfast", exact: true }),
  ).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await expect(ticket.getByRole("spinbutton", { name: "People", exact: true })).toHaveValue("6");
  expect(api.saves[0].path).toBe("/meals/1");
  expect(api.menuSaves).toEqual([]);
});

test("opens the ingredient editor directly from shopping and returns after save or cancel", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  const ticket = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await startShopping(page);
  const egg = ticket.getByRole("checkbox", { name: /Egg/ });
  await egg.check();
  await expect(egg).toBeEnabled();
  await ticket.getByRole("button", { name: "Egg", exact: true }).click();
  const usage = page.getByRole("dialog");
  await usage.getByRole("button", { name: "Edit ingredient", exact: true }).click();
  await expect(page).toHaveURL("/ingredients/1/edit");
  await expect(editorScreen(page).getByLabel("Ingredient name", { exact: true })).toHaveValue(
    "Egg",
  );
  await cancelEditor(page);
  await expect(page.getByRole("dialog", { name: "Meals with Egg", exact: true })).toBeVisible();
  await usage.getByRole("button", { name: "Edit ingredient", exact: true }).click();
  await editorScreen(page).getByLabel("Ingredient name", { exact: true }).fill("Free range egg");
  await editorScreen(page).getByRole("button", { name: "Save ingredient", exact: true }).click();
  await finishIngredientSave(page);
  await expect(
    page.getByRole("dialog", { name: "Meals with Free range egg", exact: true }),
  ).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await expect(ticket.getByRole("checkbox", { name: /^Egg,/ })).toBeChecked();
  expect(api.ingredientSaves[0].path).toBe("/ingredients/1");
});

test("browser Back and Forward retrace usage, meal preview, and editor", async ({ page }) => {
  await page.goto("/menus/1/shopping-list");
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Huevos a la mexicana", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Edit meal", exact: true }).click();
  await expect(editorScreen(page)).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("dialog", { name: "Huevos a la mexicana", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Meals with Egg", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole("dialog", { name: "Meals with Egg", exact: true })).toBeVisible();
});

test("validates people, retains failed drafts, and refreshes backend quantities after saving", async ({
  page,
  api,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Shopping list", exact: true }).click();
  const dialog = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await dialog.getByText("Adjust", { exact: true }).click();
  const people = dialog.getByRole("spinbutton", { name: "People", exact: true });
  const save = dialog.getByRole("button", { name: "Save menu people count", exact: true });
  const receipt = dialog;
  for (const value of ["", "0", "1.5"]) {
    await people.fill(value);
    await save.click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "Enter a positive whole number within the supported range.",
    );
  }
  expect(api.menuSaves).toEqual([]);
  api.menuSaveError = "Cannot save people";
  await people.fill("6");
  await save.click();
  await expect(dialog.getByRole("alert")).toHaveText("Cannot save people");
  await expect(people).toHaveValue("6");
  await expect(receipt.getByText("For 4 people", { exact: true })).toBeVisible();
  api.menuSaveError = null;
  let release!: () => void;
  api.menuSaveBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  await save.click();
  await expect(dialog.getByRole("button", { name: "Updating…", exact: true })).toBeDisabled();
  await expect(people).toBeDisabled();
  api.shoppingLists[1].people_count = 6;
  api.shoppingLists[1].items[0].quantity = "18";
  release();
  await expect(dialog.getByText("People count saved.", { exact: true })).toBeVisible();
  await expect(receipt.getByText("For 6 people", { exact: true })).toBeVisible();
  await expect(receipt.getByText("18 pieces", { exact: true })).toBeVisible();
  expect(api.menuSaves).toEqual([
    { id: 1, people_count: 6 },
    { id: 1, people_count: 6 },
  ]);
  await page.getByRole("link", { name: "Back to menus", exact: true }).click();
  await page.getByRole("link", { name: "Shopping list", exact: true }).click();
  await dialog.getByText("Adjust", { exact: true }).click();
  await expect(people).toHaveValue("6");
});

test("preserves the original receipt calculation when refreshing a saved count fails", async ({
  page,
  api,
}) => {
  await page.goto("/menus/1/shopping-list");
  await page.getByText("Adjust", { exact: true }).click();
  const people = page.getByRole("spinbutton", { name: "People", exact: true });
  await people.fill("2");
  api.readErrors["/menus/1/shopping_list"] = "Refresh unavailable";
  await page.getByRole("button", { name: "Save menu people count", exact: true }).click();
  await expect(page.getByText("People count saved.", { exact: true })).toBeVisible();
  await expect(people).toHaveValue("2");
  await expect(page.getByText(/The ticket shows the previous calculation/)).toBeVisible();
  const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await expect(receipt.getByText("For 4 people", { exact: true })).toBeVisible();
  delete api.readErrors["/menus/1/shopping_list"];
  api.shoppingLists[1].people_count = 2;
  api.shoppingLists[1].items[0].quantity = "6";
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(receipt.getByText("For 2 people", { exact: true })).toBeVisible();
  await expect(receipt.getByText("6 pieces", { exact: true })).toBeVisible();
});

test("saving people preserves notices in each cached language", async ({ page, api }) => {
  api.localizedMenus.en = [{ ...api.menus[0], generation_notices: ["English notice"] }];
  api.localizedMenus.es = [{ ...api.menus[0], generation_notices: ["Aviso en español"] }];
  await page.goto("/saved-menus");
  await expect(page.getByText("English notice", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Español", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Aviso en español", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Lista de compras", exact: true }).click();
  const dialog = page.getByRole("region", { name: "Ticket de compra", exact: true });
  await dialog.getByText("Ajustar", { exact: true }).click();
  await dialog.getByRole("spinbutton", { name: "Personas", exact: true }).fill("3");
  api.shoppingLists[1].people_count = 3;
  await dialog.getByRole("button", { name: "Guardar para el menú", exact: true }).click();
  await expect(dialog.getByText("Número de personas guardado.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Volver a los menús", exact: true }).click();
  await expect(page.getByText("Aviso en español", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("English notice", { exact: true })).toBeVisible();
  await expect(page.getByText("Aviso en español", { exact: true })).toHaveCount(0);
});

test(
  "opens recipes from a saved purchase without losing the check",
  { tag: "@responsive" },
  async ({ page, api }) => {
    await page.goto("/");
    const open = page.getByRole("link", { name: "Shopping list", exact: true });
    await open.click();
    const ticket = page.getByRole("region", { name: "Shopping receipt", exact: true });
    await startShopping(page);
    const checked = ticket.getByRole("checkbox", { name: /Egg/ });
    await checked.check();
    await expect(checked).toBeEnabled();
    expect(api.reads["/ingredients"] ?? 0).toBe(0);
    const ingredient = ticket.getByRole("button", { name: "Egg", exact: true });
    await ingredient.click();
    const recipes = page.getByRole("dialog", { name: "Meals with Egg", exact: true });
    const recipe = recipes.getByRole("button", { name: /^Huevos a la mexicana/ });
    await expect(recipe).toBeVisible();
    expect(api.reads["/meals"] ?? 0).toBe(0);
    expect(api.reads["/meals/1"] ?? 0).toBe(0);
    await recipe.click();
    const detail = page.getByRole("dialog", { name: "Huevos a la mexicana", exact: true });
    await expect(
      detail.getByText("Eggs with tomato, onion, and chile.", { exact: true }),
    ).toBeVisible();
    await expect(detail.getByText(/2 pieces · Egg/)).toBeVisible();
    await expect(detail.getByRole("button", { name: "Edit meal", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await detail.getByRole("button", { name: "Back to meals", exact: true }).click();
    await expect(recipe).toBeFocused();
    await recipes.getByRole("button", { name: "Close", exact: true }).click();
    await expect(ingredient).toBeFocused();
    await expect(checked).toBeChecked();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
    await page.getByRole("link", { name: "Back to menus", exact: true }).click();
    await expect(page).toHaveURL("/");
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
    expect(api.menuSaves).toEqual([]);
  },
);

test("retries menu lookup and explains an ingredient not used in that menu", async ({
  page,
  api,
}) => {
  api.readErrors["/menus/1"] = "Menus unavailable";
  await page.goto("/menus/1/shopping-list");
  await page.getByRole("button", { name: "Tomato", exact: true }).click();
  const recipes = page.getByRole("dialog", { name: "Meals with Tomato", exact: true });
  await expect(recipes.getByRole("alert")).toHaveText("Menus unavailable");
  delete api.readErrors["/menus/1"];
  await recipes.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    recipes.getByText("No meals in this menu use this ingredient.", { exact: true }),
  ).toBeVisible();
  expect(api.reads["/menus"]).toBeUndefined();
  expect(api.reads["/menus/summaries"]).toBeUndefined();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Tomato", exact: true })).toBeFocused();
});

test(
  "packs complete categories into responsive columns without losing checklist state",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const categories = ["produce", "pantry", "frozen"] as const;
    api.shoppingLists[1].items = Array.from({ length: 36 }, (_, index) => ({
      ingredient_id: 100 + index,
      name: `Very long ingredient name with preparation variety ${String(index + 1).padStart(2, "0")}`,
      shopping_category: categories[Math.floor(index / 12)],
      quantity: "1",
      unit: "g",
      status: "calculated",
      required_quantity: "1",
      required_unit: "g",
    }));
    await page.goto("/menus/1/shopping-list");
    const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
    await startShopping(page);
    await expect(receipt.getByRole("checkbox")).toHaveCount(36);
    const first = receipt.getByRole("checkbox").first();
    await expect(receipt.getByRole("heading", { level: 3 })).toHaveText([
      "Fruit & vegetables",
      "Pantry",
      "Frozen foods",
    ]);
    const last = receipt.getByRole("checkbox").last();
    const firstBox = (await first.boundingBox())!;
    const lastBox = (await last.boundingBox())!;
    if (page.viewportSize()!.width < 760) {
      expect(Math.abs(firstBox.x - lastBox.x)).toBeLessThan(2);
      expect(lastBox.y).toBeGreaterThan(firstBox.y);
    } else {
      expect(lastBox.x).toBeGreaterThan(firstBox.x + 100);
    }
    await first.check();
    const progress = receipt.getByRole("status");
    await last.scrollIntoViewIfNeeded();
    await expect(progress).toBeInViewport();
    await page.setViewportSize({ width: 320, height: 900 });
    await expect(receipt.getByRole("checkbox")).toHaveCount(36);
    await expect(first).toBeChecked();
    expect(await receipt.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  },
);

test("ingredient usage lists only distinct meals from the selected menu", async ({ page, api }) => {
  const outsideMeal = {
    ...structuredClone(api.meals[0]),
    id: 40,
    name: "Egg meal outside this menu",
  };
  api.meals.push(outsideMeal);
  api.menus.push({
    ...structuredClone(api.menus[0]),
    id: 2,
    days: [
      copyScheduledDay(
        {
          id: 50,
          weekday: "Monday",
          meals: [{ ...outsideMeal, meal_type_id: 1, meal_type: "breakfast" }],
        },
        2,
      ),
    ],
  });
  api.shoppingLists[2] = { ...structuredClone(api.shoppingLists[1]), menu_id: 2 };
  await page.goto("/menus/1/shopping-list");
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  const usage = page.getByRole("dialog", { name: "Meals with Egg", exact: true });
  await expect(
    usage.getByRole("button", { name: "Huevos a la mexicana", exact: true }),
  ).toHaveCount(1);
  await expect(usage.getByRole("button", { name: outsideMeal.name, exact: true })).toHaveCount(0);
  await expect(usage.getByRole("textbox", { name: "Ingredient name", exact: true })).toHaveCount(0);
  await expect(usage.getByRole("button", { name: "Save ingredient", exact: true })).toHaveCount(0);
  expect(api.reads["/ingredients"] ?? 0).toBe(0);
  expect(api.reads["/meals"] ?? 0).toBe(0);
  await page.keyboard.press("Escape");
  await page.goto("/menus/2/shopping-list");
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  await expect(usage.getByRole("button", { name: outsideMeal.name, exact: true })).toBeVisible();
  await expect(
    usage.getByRole("button", { name: "Huevos a la mexicana", exact: true }),
  ).toHaveCount(0);
});

test("unquantified products remain simple and checking them survives reload", async ({
  page,
  api,
}) => {
  api.ingredients.push({ id: 3, name: "Mayonnaise", shopping_category: "pantry" });
  api.shoppingLists[1].items = [
    {
      ingredient_id: 3,
      name: "Mayonnaise",
      shopping_category: "pantry",
      quantity: null,
      unit: null,
      status: "unquantified",
      required_quantity: null,
      required_unit: null,
      presentation: {
        ingredient_id: 3,
        mode: "package",
        shopping_unit: "jar",
        package_quantity: "250",
        package_unit: "g",
      },
    },
  ];
  await page.goto("/menus/1/shopping-list");
  const receipt = page.getByRole("region", { name: "Shopping receipt", exact: true });
  await startShopping(page);
  const item = receipt.getByRole("checkbox", { name: "Mayonnaise", exact: true });
  await expect(item).toBeVisible();
  await expect(receipt.getByRole("listitem")).toHaveCount(1);
  await expect(receipt.getByRole("listitem")).toHaveText("Mayonnaise");
  await item.check();
  await expect(item).toBeEnabled();
  await expect(receipt.getByRole("status")).toHaveText("1 of 1 checked");
  await expect(receipt.getByText(/Incomplete|reference|250|Calculation details/)).toHaveCount(0);
  await page.reload();
  await expect(item).toBeChecked();
  expect(api.referenceSaves).toEqual([]);
});

test("renders measured purchases and packaged groceries without fabricated amounts", async ({
  page,
  api,
}) => {
  const base = api.shoppingLists[1].items[0];
  api.shoppingLists[1].items = [
    { ...base, quantity: "3", unit: "piece" },
    {
      ...base,
      ingredient_id: 20,
      name: "Mayonnaise",
      quantity: null,
      unit: null,
      status: "unquantified",
      required_quantity: null,
      required_unit: null,
    },
    {
      ...base,
      ingredient_id: 21,
      name: "Jam",
      quantity: null,
      unit: null,
      status: "unquantified",
      required_quantity: null,
      required_unit: null,
    },
  ];
  await page.goto("/menus/1/shopping-list");
  await expect(page.getByText("3 pieces", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mayonnaise", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Jam", exact: true })).toBeVisible();
  await expect(page.getByText(/null|NaN|undefined/)).toHaveCount(0);
});
