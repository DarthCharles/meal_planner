import type { Page } from "@playwright/test";

import { expect, type MockApi, test } from "./fixtures/app";
import { mealNamed, menuId } from "./fixtures/data";

const menuPath = `/menus/${menuId}`;
const wednesdayLunch = (api: MockApi) =>
  api.menus[0].days[2].slots.find(({ meal_type }) => meal_type === "lunch")!;

async function openPicker(page: Page) {
  await page.goto(menuPath);
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  await page.getByRole("button", { name: /^Change Wednesday lunch: / }).click();
  return page.getByRole("dialog", { name: "Edit Wednesday lunch" });
}

test("lists swaps first and updates both counts with accent-insensitive search", async ({
  page,
  api,
}) => {
  wednesdayLunch(api).meal = mealNamed("Pasta");
  api.meals.find(({ name }) => name === "Tuna salad")!.name = "Túna salad";
  api.meals.find(({ name }) => name === "Lentil soup")!.name = "Léntil salad";
  const picker = await openPicker(page);
  const swaps = picker.getByRole("region", { name: "Swap with another day" });
  const replacements = picker.getByRole("region", { name: "Replace with a recipe" });
  const search = picker.getByRole("searchbox", { name: "Search recipes" });
  await expect(picker.getByRole("region")).toHaveText([
    /^Swap with another day/,
    /^Replace with a recipe/,
  ]);
  await expect(picker.getByText("Current: Pasta")).toBeVisible();
  const swap = swaps.getByRole("button", { name: "Swap with Túna salad from Tuesday lunch" });
  await expect(swap).toBeEnabled();
  await expect(swaps.getByText("Tuesday lunch", { exact: true })).toBeVisible();
  await expect(replacements.getByText("Lunch and Dinner", { exact: true }).first()).toBeVisible();

  await search.fill("LENTIL SALAD");
  await expect(swaps.getByRole("heading").getByText("0", { exact: true })).toBeVisible();
  await expect(swaps.getByText("No meals to swap match your search.")).toBeVisible();
  await expect(replacements.getByRole("heading").getByText("1", { exact: true })).toBeVisible();
  const use = replacements.getByRole("button", { name: "Use Léntil salad" });
  await search.press("Enter");
  await expect(use).toBeFocused();

  await search.fill("TUNA SALAD");
  await expect(swap).toBeEnabled();
  await expect(swaps.getByRole("heading").getByText("6", { exact: true })).toBeVisible();
  await expect(replacements.getByRole("heading").getByText("0", { exact: true })).toBeVisible();
  await expect(replacements.getByText("No replacement recipes match your search.")).toBeVisible();
});

test("random pick clears a hiding search and focuses and announces a recipe without saving", async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 950, height: 440 });
  const target = wednesdayLunch(api);
  target.meal = mealNamed("Pasta");
  const picker = await openPicker(page);
  const search = picker.getByRole("searchbox", { name: "Search recipes" });
  await search.fill("no matching recipe");
  await picker.getByRole("button", { name: "I’m feeling lucky" }).click();
  await expect(search).toHaveValue("");
  const use = picker.getByRole("button", { name: "Use Lentil soup", exact: true });
  await expect(use).toBeFocused();
  await expect(use).toBeInViewport({ ratio: 1 });
  await expect(picker.getByRole("status")).toHaveText("Random recipe: Lentil soup");
  await expect(picker).toBeVisible();
  expect(api.calls("PATCH", `${menuPath}/slots/${target.id}`)).toHaveLength(0);
  expect(api.calls("POST", `${menuPath}/swaps`)).toHaveLength(0);
});

test("explains when there are no options in either section", async ({ page, api }) => {
  const target = wednesdayLunch(api);
  api.override("GET", `${menuPath}/slots/${target.id}/options`, {
    status: 200,
    body: { data: { slot_id: target.id, swaps: [], replacements: [] } },
  });
  const picker = await openPicker(page);
  await expect(
    picker.getByText("No meals from another day can swap with this meal."),
  ).toBeVisible();
  await expect(picker.getByText("No unused recipes fit this meal time.")).toBeVisible();
  await expect(picker.getByRole("heading").getByText("0", { exact: true })).toHaveCount(2);
});

test("shows loading rows and can retry a failed options request", async ({ page, api }) => {
  const path = `${menuPath}/slots/${wednesdayLunch(api).id}/options`;
  const pending = api.hold("GET", path);
  const failure = api.override("GET", path, {
    status: 503,
    body: { error: { code: "database_busy" } },
  });
  const picker = await openPicker(page);
  try {
    await pending.reached;
    await expect(picker.getByRole("status", { name: "Loading recipes…" })).toBeVisible();
    await expect(picker.getByRole("searchbox")).toBeEditable();
    await expect(picker.getByRole("button", { name: "I’m feeling lucky" })).toHaveCount(0);
    await expect(picker.getByRole("button", { name: "Use Lentil soup" })).toHaveCount(0);
  } finally {
    pending.release();
  }
  const retry = picker.getByRole("button", { name: "Try again" });
  await expect(retry).toBeEnabled();
  failure.stop();
  await retry.click();
  await expect(picker.getByRole("button", { name: "Use Lentil soup" })).toBeEnabled();
  await expect(retry).toHaveCount(0);
});

test("can use a replacement while its meal times are loading or unavailable", async ({
  page,
  api,
}) => {
  const pending = api.hold("GET", "/meals");
  api.override("GET", "/meals", {
    status: 503,
    body: { error: { code: "database_busy" } },
  });
  const picker = await openPicker(page);
  const use = picker.getByRole("button", { name: "Use Lentil soup" });
  const row = picker.getByRole("listitem").filter({
    has: page.getByRole("button", { name: "Use Lentil soup", exact: true }),
  });
  const failed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/meals" && response.status() === 503,
  );
  try {
    await pending.reached;
    await expect(use).toBeEnabled();
    await expect(row.getByRole("paragraph")).toHaveText(["Lentil soup"]);
  } finally {
    pending.release();
  }
  await failed;
  await expect(use).toBeEnabled();
  await expect(row.getByRole("paragraph")).toHaveText(["Lentil soup"]);
  await expect(picker.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await use.click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByText("Replaced Wednesday lunch with Lentil soup")).toBeVisible();
});

test("only the tapped action shows progress and the picker stays open while saving", async ({
  page,
  api,
}) => {
  const original = mealNamed("Pasta");
  const target = wednesdayLunch(api);
  target.meal = original;
  const picker = await openPicker(page);
  const path = `${menuPath}/slots/${target.id}`;
  const pending = api.hold("PATCH", path);
  const use = picker.getByRole("button", { name: "Use Lentil soup" });
  const swap = picker.getByRole("button", { name: "Swap with Tuna salad from Tuesday lunch" });
  try {
    await use.click();
    await pending.reached;
    await expect(use).toHaveAttribute("aria-busy", "true");
    await expect(swap).toBeDisabled();
    await expect(swap).not.toHaveAttribute("aria-busy", "true");
    await expect(picker.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(picker).toBeVisible();
  } finally {
    pending.release();
  }
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  expect(api.calls("PATCH", path).map(({ body }) => body)).toEqual([
    { expected_meal_id: original.id, meal_id: mealNamed("Lentil soup").id },
  ]);
});

test("refreshes a stale slot and uses the newly displayed meal for the next save", async ({
  page,
  api,
}) => {
  const original = mealNamed("Pasta");
  const updated = mealNamed("Tuna salad");
  const target = wednesdayLunch(api);
  target.meal = original;
  const picker = await openPicker(page);
  const use = picker.getByRole("button", { name: "Use Lentil soup" });
  await expect(use).toBeEnabled();

  target.meal = updated;
  await use.click();
  await expect(
    picker.getByText("The menu changed. Review the updated menu and choose again."),
  ).toBeVisible();
  await expect(picker.getByText("Current: Tuna salad")).toBeVisible();
  expect(target.meal.id).toBe(updated.id);
  await use.click();
  await expect(picker).toHaveCount(0);
  const path = `${menuPath}/slots/${target.id}`;
  expect(api.calls("PATCH", path).map(({ body }) => body)).toEqual(
    [original, updated].map(({ id }) => ({
      expected_meal_id: id,
      meal_id: mealNamed("Lentil soup").id,
    })),
  );
});

test("refreshes replacements when the recipe was added elsewhere", async ({ page, api }) => {
  const target = wednesdayLunch(api);
  const originalId = target.meal.id;
  const picker = await openPicker(page);
  const use = picker.getByRole("button", { name: "Use Lentil soup" });
  await expect(use).toBeEnabled();

  const tuesday = api.menus[0].days[1].slots.find(({ meal_type }) => meal_type === "lunch")!;
  tuesday.meal = mealNamed("Lentil soup");
  await use.click();
  await expect(picker.getByText("That recipe is already on this week’s menu.")).toBeVisible();
  await expect(use).toHaveCount(0);
  expect(target.meal.id).toBe(originalId);
});

for (const missing of ["menu", "slot"] as const) {
  test(`leaves edit mode if the ${missing} disappears before saving`, async ({ page, api }) => {
    const target = wednesdayLunch(api);
    const picker = await openPicker(page);
    const use = picker.getByRole("button", { name: "Use Lentil soup" });
    await expect(use).toBeEnabled();

    if (missing === "menu") api.menus.length = 0;
    else {
      const wednesday = api.menus[0].days[2];
      wednesday.slots = wednesday.slots.filter(({ id }) => id !== target.id);
    }
    await use.click();
    await expect(picker).toHaveCount(0);
    const message =
      missing === "menu" ? "This menu no longer exists." : "This meal slot no longer exists.";
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  });
}

test(
  "keeps long Spanish picker rows and actions inside the dialog",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const longName =
      "Ensalada de garbanzos con tomates asados, espinacas frescas y aderezo de limón";
    wednesdayLunch(api).meal = mealNamed("Pasta");
    api.meals.find(({ name }) => name === "Tuna salad")!.name = longName;
    api.meals.find(({ name }) => name === "Lentil soup")!.name = `Sopa de lentejas con ${longName}`;
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(menuPath);
    await page.getByRole("button", { name: "Editar menú", exact: true }).click();
    await page.getByRole("button", { name: /^Cambiar comida del miércoles: / }).click();
    const picker = page.getByRole("dialog", { name: "Editar comida del miércoles" });
    const search = picker.getByRole("searchbox", { name: "Buscar recetas" });
    await expect(picker).toBeVisible();

    for (const { term, actionName, recipe } of [
      { term: "ensalada", actionName: /^Cambiar por .*martes/, recipe: longName },
      {
        term: "sopa",
        actionName: /^Usar Sopa de lentejas/,
        recipe: `Sopa de lentejas con ${longName}`,
      },
    ]) {
      await search.fill(term);
      const action = picker.getByRole("button", { name: actionName });
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeInViewport({ ratio: 1 });
      const dialogBox = (await picker.boundingBox())!;
      const actionBox = (await action.boundingBox())!;
      const row = picker.getByRole("listitem").filter({
        has: page.getByRole("button", { name: actionName }),
      });
      if (term === "ensalada") {
        await expect(row.getByText("Comida del martes", { exact: true })).toBeVisible();
      }
      const nameBox = (await row.getByText(recipe, { exact: true }).boundingBox())!;
      expect(actionBox.width).toBeGreaterThanOrEqual(44);
      expect(actionBox.height).toBeGreaterThanOrEqual(44);
      expect(actionBox.x + actionBox.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
      expect(nameBox.x + nameBox.width).toBeLessThan(actionBox.x);
      expect(nameBox.height).toBeGreaterThan(24);
    }
  },
);
