import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures/app";
import { copyScheduledDay, meals } from "./fixtures/data";

function dayCard(page: Page, day: string) {
  return page.getByRole("article").filter({
    has: page.getByRole("heading", { name: day, exact: true }),
  });
}

async function openPicker(page: Page, title: string) {
  const opener = page.getByRole("button", { name: title, exact: true });
  await opener.click();
  const picker = page.getByRole("dialog", { name: title, exact: true });
  await expect(picker.getByRole("heading", { name: title, exact: true })).toBeFocused();
  return { opener, picker, confirm: picker.getByRole("button", { name: "Replace meal" }) };
}

const soup = {
  ...meals[1],
  id: 4,
  name: "Sopa de lentejas",
  preferred_days: ["sunday" as const],
  ingredients: meals[0].ingredients,
};

test("replaces a meal without a swap partner, waits for confirmation, and retries a failed save", async ({
  page,
  api,
}) => {
  const menu = api.menus[0];
  const [, tuesday, wednesday] = menu.days;
  const current = wednesday.meals[1];
  const duplicate = { ...meals[2], meal_types: ["breakfast", "dinner", "lunch"] };
  const libraryOnly = { ...soup, id: 5, name: "Ensalada de jalapeño", meal_types: ["lunch"] };
  api.meals = [meals[0], meals[1], duplicate, soup, libraryOnly];
  tuesday.meals[2] = { ...tuesday.meals[2], ...soup };
  wednesday.meals[2] = { ...wednesday.meals[2], ...duplicate };

  await page.goto("/");
  const shopping = page.getByRole("link", { name: "Shopping list", exact: true });
  await shopping.click();
  const receipt = page.getByRole("region", { name: "Shopping receipt" });
  await expect(receipt.getByText("12 pieces")).toBeVisible();
  await page.getByRole("link", { name: "Back to menus" }).click();
  const title = "Replace Wednesday lunch";
  await expect(page.getByRole("button", { name: title, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  const wednesdayCard = dayCard(page, "Wednesday");
  await expect(wednesdayCard.getByRole("button", { name: /^Swap Calabacitas/ })).toHaveCount(0);
  expect(api.reads["/meals"] ?? 0).toBe(0);

  const { opener, picker, confirm } = await openPicker(page, title);
  await expect(picker.getByText("Current meal", { exact: true })).toBeVisible();
  await expect(picker.getByText(current.name, { exact: true })).toBeVisible();
  const search = picker.getByRole("searchbox", { name: "Search recipes" });
  await expect(picker.getByRole("radio")).toHaveCount(2);
  await expect(picker.getByRole("radio", { name: soup.name })).toBeVisible();
  await expect(picker.getByRole("radio", { name: libraryOnly.name })).toBeVisible();
  await search.fill("huevos");
  await expect(picker.getByText("No eligible recipes match your search.")).toBeVisible();
  await search.fill(" LENTEJAS ");
  const choice = picker.getByRole("radio", { name: soup.name });
  await expect(picker.getByRole("radio")).toHaveCount(1);
  await choice.press("Space");
  await expect(choice).toBeChecked();
  await search.fill("JALAPENO");
  await expect(picker.getByRole("radio", { name: libraryOnly.name })).toBeVisible();
  await expect(choice).toHaveCount(0);
  await expect(picker.getByText(`Selected: ${soup.name}`, { exact: true })).toBeVisible();
  await expect(confirm).toBeEnabled();
  await picker.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(choice).toBeChecked();
  await picker.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(opener).toBeFocused();
  expect(api.mealAssignmentSaves).toHaveLength(0);

  await opener.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const scroll = await page.evaluate(() => window.scrollY);
  await opener.press("Enter");
  await expect(confirm).toBeDisabled();
  await choice.click();

  let finishSave!: () => void;
  api.mealAssignmentBarrier = new Promise<void>((resolve) => {
    finishSave = resolve;
  });
  api.mealAssignmentError = { status: 500, errors: "Save unavailable" };
  const request = {
    id: menu.id,
    language: "en",
    body: {
      assignments: [
        {
          assignment_id: current.assignment_id,
          expected_meal_id: current.id,
          meal_id: soup.id,
        },
      ],
    },
  };

  try {
    await confirm.click();
    await expect.poll(() => api.mealAssignmentSaves).toEqual([request]);
    await expect(picker.getByText("Replacing meal…")).toBeVisible();
    await expect(confirm).toBeDisabled();
    await expect(picker.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await expect(picker.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(picker).toBeVisible();
    const today = page.getByRole("region", { name: "Today’s menu", includeHidden: true });
    await expect(
      today.getByRole("button", { name: `View Lunch: ${current.name}`, includeHidden: true }),
    ).toBeVisible();
  } finally {
    finishSave();
  }

  await expect(picker.getByText("Save unavailable")).toBeVisible();
  await expect(choice).toBeChecked();
  await expect(confirm).toBeEnabled();
  delete api.mealAssignmentError;
  const confirmedName = "Sopa de lentejas con tomate";
  api.meals = api.meals.map((recipe) =>
    recipe.id === soup.id ? { ...recipe, name: confirmedName } : recipe,
  );
  const egg = api.shoppingLists[menu.id].items[0];
  egg.quantity = "20";
  egg.required_quantity = "20";
  const receiptReads = api.reads["/menus/1/shopping_list"];
  let refreshReceipt!: () => void;
  api.readBarriers["/menus/1/shopping_list"] = new Promise<void>((resolve) => {
    refreshReceipt = resolve;
  });
  try {
    await confirm.click();
    await expect.poll(() => api.reads["/menus/1/shopping_list"]).toBeGreaterThan(receiptReads);
    await expect(picker).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scroll);
    await expect(page.getByRole("button", { name: "Edit menu", pressed: true })).toBeVisible();
    const editing = page.getByRole("group", { name: "Edit menu" });
    const saved = `Wednesday lunch updated to ${confirmedName}.`;
    await expect(editing.getByText(saved)).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: saved })).toHaveText(saved);
    await expect(opener).toBeEnabled();
    await expect(
      wednesdayCard.getByRole("button", { name: `View Lunch: ${confirmedName}` }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Today’s menu" }).getByRole("button", {
        name: `View Lunch: ${confirmedName}`,
      }),
    ).toBeVisible();
    expect(api.mealAssignmentSaves).toEqual([request, request]);
    expect(menu.days[2].meals[1].assignment_id).toBe(current.assignment_id);
  } finally {
    refreshReceipt();
  }

  await shopping.click();
  await expect(receipt.getByText("20 pieces")).toBeVisible();
  await receipt.getByRole("button", { name: "Egg", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Meals with Egg" })).toContainText(confirmedName);
});

test("refreshes an older saved week after a conflict and requires a fresh recipe choice", async ({
  page,
  api,
}) => {
  const archive = {
    ...api.menus[0],
    id: 2,
    from: "2026-10-12T00:00:00Z",
    to: "2026-10-18T23:59:59Z",
  };
  const tea = "Afternoon tea";
  const current = { ...meals[1], meal_type: tea, meal_type_id: 4 };
  const changed = { ...meals[0], meal_types: [tea] };
  const candidate = { ...soup, meal_types: [tea] };
  archive.days = [copyScheduledDay({ id: 10, weekday: "Tuesday", meals: [current] }, archive.id)];
  api.menus.push(archive);
  api.meals.push(candidate);
  api.mealAssignmentError = { status: 409, code: "stale_assignment" };

  await page.goto("/saved-menus");
  await page
    .getByRole("navigation", { name: "Saved weeks" })
    .getByRole("button", { name: /Oct 12/ })
    .click();
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  const { opener, picker, confirm } = await openPicker(page, `Replace Tuesday ${tea}`);
  const recipe = picker.getByRole("radio", { name: candidate.name });
  await expect(picker.getByRole("radio")).toHaveCount(1);
  await recipe.click();
  const slot = archive.days[0].meals[0];
  archive.days[0].meals[0] = { ...slot, ...changed };
  const reads = api.reads["/menus/2"];
  await confirm.click();

  await expect(
    picker.getByText("The schedule changed. Choose a recipe for the updated slot."),
  ).toBeVisible();
  await expect(picker.getByText(changed.name, { exact: true })).toBeVisible();
  await expect(recipe).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  expect(api.reads["/menus/2"]).toBeGreaterThan(reads);
  expect(api.mealAssignmentSaves[0].body.assignments).toEqual([
    { assignment_id: slot.assignment_id, expected_meal_id: slot.id, meal_id: candidate.id },
  ]);

  delete api.mealAssignmentError;
  await recipe.click();
  await confirm.click();
  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(
    dayCard(page, "Tuesday").getByRole("button", { name: `View ${tea}: ${candidate.name}` }),
  ).toBeVisible();
  expect(api.mealAssignmentSaves[1]).toEqual({
    id: archive.id,
    language: "en",
    body: {
      assignments: [
        { assignment_id: slot.assignment_id, expected_meal_id: changed.id, meal_id: candidate.id },
      ],
    },
  });
});

for (const missing of ["slot", "menu"] as const) {
  test(`updates the picker when the ${missing} disappears`, async ({ page, api }) => {
    api.meals.push(soup);
    await page.goto("/");
    await page.getByRole("button", { name: "Edit menu" }).click();
    const { picker, confirm } = await openPicker(page, "Replace Tuesday lunch");
    await picker.getByRole("radio", { name: soup.name }).click();
    if (missing === "slot") {
      api.menus[0].days[1].meals.splice(1, 1);
      api.mealAssignmentError = { status: 404, code: "assignment_not_found" };
    } else {
      api.menus = [];
      api.mealAssignmentError = { status: 404, code: "menu_not_found" };
    }
    await confirm.click();
    await expect(
      picker.getByText(
        missing === "slot"
          ? "This meal slot is no longer available."
          : "This menu is no longer available.",
        { exact: false },
      ),
    ).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await picker.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Replace Tuesday lunch", exact: true }),
    ).toHaveCount(0);
    expect(api.mealAssignmentSaves).toHaveLength(1);
  });
}

test("loads the library on open and offers retry followed by the empty state", async ({
  page,
  api,
}) => {
  let finishLoad!: () => void;
  api.readBarriers["/meals"] = new Promise<void>((resolve) => {
    finishLoad = resolve;
  });
  api.readErrors["/meals"] = "Library unavailable";
  await page.goto("/");
  await page.getByRole("button", { name: "Edit menu" }).click();
  expect(api.reads["/meals"] ?? 0).toBe(0);
  const { picker, confirm } = await openPicker(page, "Replace Tuesday lunch");

  try {
    await expect(picker.getByText("Loading recipes…")).toBeVisible();
    await expect(confirm).toBeDisabled();
  } finally {
    finishLoad();
  }
  await expect(picker.getByText("Could not load the recipe library.")).toBeVisible();
  const readsBeforeRetry = api.reads["/meals"];
  delete api.readErrors["/meals"];
  await picker.getByRole("button", { name: "Try again" }).click();
  await expect(picker.getByText("No other recipes fit this slot.")).toBeVisible();
  await expect(confirm).toBeDisabled();
  expect(api.reads["/meals"]).toBe(readsBeforeRetry + 1);
});

for (const labels of [
  {
    locale: "en",
    edit: "Edit menu",
    title: "Replace Tuesday lunch",
    search: "Search recipes",
    confirm: "Replace meal",
    cancel: "Cancel",
    done: "Done",
  },
  {
    locale: "es",
    edit: "Editar menú",
    title: "Reemplazar comida del martes",
    search: "Buscar recetas",
    confirm: "Reemplazar comida",
    cancel: "Cancelar",
    done: "Listo",
  },
]) {
  test(
    `fits the ${labels.locale} replacement picker and row controls at narrow widths`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      const longName = "Calabacitas con elote, queso fresco y salsa de tomates asados";
      api.menus[0].days[1].meals[1].name = longName;
      api.meals.push(
        ...Array.from({ length: 9 }, (_, index) => ({
          ...soup,
          id: 4 + index,
          name: `${longName} ${index + 1}`,
        })),
      );
      await page.addInitScript(
        (locale) => localStorage.setItem("comal.locale", locale),
        labels.locale,
      );
      await page.goto("/");
      await page.getByRole("button", { name: labels.edit, exact: true }).click();
      const { opener, picker } = await openPicker(page, labels.title);
      const search = picker.getByRole("searchbox", { name: labels.search });
      const confirm = picker.getByRole("button", { name: labels.confirm, exact: true });
      const cancel = picker.getByRole("button", { name: labels.cancel, exact: true });
      await expect(search).toBeInViewport();
      await expect(confirm).toBeInViewport();
      await expect(cancel).toBeInViewport();
      const recipes = picker.getByRole("radiogroup");
      await expect(recipes.getByRole("radio")).toHaveCount(9);
      const body = picker.locator("[data-dialog-scroll-body]");
      await expect(body).toBeVisible();
      await expect(recipes.getByRole("radio").first()).toBeVisible();
      expect(await picker.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        await picker.evaluate((element) => element.clientWidth),
      );
      const viewport = page.viewportSize()!;
      await search.focus();
      if (viewport.width === 320) {
        await expect
          .poll(async () => {
            const box = (await picker.boundingBox())!;
            return Math.max(Math.abs(box.y), Math.abs(box.y + box.height - viewport.height));
          })
          .toBeLessThanOrEqual(2);
        const { visibleTop, visibleBottom } = await search.evaluate((element) => {
          const visible = window.visualViewport!;
          const height = 260;
          const offsetTop = 24;
          Object.defineProperties(visible, {
            height: { configurable: true, value: height },
            offsetTop: { configurable: true, value: offsetTop },
          });
          visible.dispatchEvent(new Event("resize"));
          element.addEventListener(
            "blur",
            () => {
              Reflect.deleteProperty(visible, "height");
              // Safari can briefly retain its offset after the keyboard closes.
              visible.dispatchEvent(new Event("resize"));
            },
            { once: true },
          );
          return { visibleTop: offsetTop, visibleBottom: offsetTop + height };
        });
        await expect
          .poll(async () => {
            const box = (await picker.boundingBox())!;
            return Math.max(
              Math.abs(box.y - visibleTop),
              Math.abs(box.y + box.height - visibleBottom),
            );
          })
          .toBeLessThanOrEqual(2);
        await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
        expect(await picker.evaluate((element) => element.scrollTop)).toBe(0);
        const confirmBottom = await confirm.evaluate(
          (element) => element.getBoundingClientRect().bottom,
        );
        expect(confirmBottom).toBeLessThanOrEqual(visibleBottom);
        await expect
          .poll(async () => {
            const input = (await search.boundingBox())!;
            const drawer = (await picker.boundingBox())!;
            return input.y >= drawer.y && input.y + input.height <= visibleBottom;
          })
          .toBe(true);

        const confirmTop = (await confirm.boundingBox())!.y;
        const cancelTop = (await cancel.boundingBox())!.y;
        await search.fill("no matching recipe");
        await expect(recipes).toHaveCount(0);
        expect((await confirm.boundingBox())!.y).toBeCloseTo(confirmTop);
        expect((await cancel.boundingBox())!.y).toBeCloseTo(cancelTop);
      }

      await search.fill(`${longName} 9`);
      const match = picker.getByRole("radio", { name: `${longName} 9` });
      await search.press("Enter");
      await expect(match).toBeFocused();
      await expect(confirm).toBeDisabled();
      if (viewport.width === 320) {
        await expect
          .poll(async () => {
            const box = (await picker.boundingBox())!;
            return Math.max(Math.abs(box.y), Math.abs(box.y + box.height - viewport.height));
          })
          .toBeLessThanOrEqual(2);
      }
      await match.press("Space");
      await expect(confirm).toBeEnabled();
      await cancel.click();
      await expect(opener).toBeFocused();
      const bounds = (await opener.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
      await expect(page.getByRole("button", { name: labels.done, exact: true })).toBeInViewport();
      expect(api.mealAssignmentSaves).toHaveLength(0);
    },
  );
}
