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

test("loads unused recipes on open and stages a dice selection until confirmation", async ({
  page,
  api,
}) => {
  const menu = api.menus[0];
  const [, tuesday, wednesday] = menu.days;
  const current = wednesday.meals[1];
  tuesday.meals[2] = { ...tuesday.meals[2], ...soup };
  const unused = { ...soup, id: 5, name: "Ensalada de jalapeño" };
  api.meals.push(soup, unused);
  const candidatesPath = `/menus/${menu.id}/meal_assignments/${current.assignment_id}/replacement_candidates`;

  await page.goto("/");
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  expect(api.reads[candidatesPath] ?? 0).toBe(0);
  const { opener, picker, confirm } = await openPicker(page, "Replace Wednesday lunch");
  await expect(picker.getByRole("radio")).toHaveCount(1);
  await expect(picker.getByRole("radio", { name: unused.name })).toBeVisible();
  expect(api.reads[candidatesPath]).toBeGreaterThan(0);
  const search = picker.getByRole("searchbox", { name: "Search recipes" });
  await search.fill("unmatched recipe");
  await expect(picker.getByText("No eligible recipes match your search.")).toBeVisible();
  await expect(confirm).toBeDisabled();

  const dice = picker.getByRole("button", { name: "I’m feeling lucky" });
  await dice.click();
  await expect(search).toHaveValue("");
  await expect(picker.getByRole("radio", { name: unused.name })).toBeChecked();
  await expect(picker.getByText(`Current: ${current.name}`, { exact: true })).toBeVisible();
  expect(api.unusedMealReplacements).toHaveLength(0);

  await confirm.click();
  await expect(picker).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(dayCard(page, "Wednesday").getByText(unused.name, { exact: true })).toBeVisible();
  await expect(dayCard(page, "Tuesday").getByText(soup.name, { exact: true })).toBeVisible();
  const request = {
    id: menu.id,
    assignmentId: current.assignment_id,
    language: "en",
    body: { expected_meal_id: current.id, meal_id: unused.id },
  };
  expect(api.unusedMealReplacements).toEqual([request]);
  expect(api.mealAssignmentSaves).toHaveLength(0);
});

test("refreshes the candidates if another edit schedules the selected recipe", async ({
  page,
  api,
}) => {
  const [, tuesday, wednesday] = api.menus[0].days;
  const current = wednesday.meals[1];
  api.meals.push(soup);

  await page.goto("/");
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  const { picker, confirm } = await openPicker(page, "Replace Wednesday lunch");
  const dice = picker.getByRole("button", { name: "I’m feeling lucky" });
  await dice.click();
  await expect(picker.getByRole("radio", { name: soup.name })).toBeChecked();

  tuesday.meals[2] = { ...tuesday.meals[2], ...soup };
  await confirm.click();

  await expect(
    picker.getByText("That recipe is now on this week’s menu.", { exact: false }),
  ).toBeVisible();
  await expect(picker.getByText(`Current: ${current.name}`, { exact: true })).toBeVisible();
  await expect(picker.getByRole("radio")).toHaveCount(0);
  await expect(confirm).toBeDisabled();
});

test("replaces a meal without a swap partner, waits for confirmation, and retries a failed save", async ({
  page,
  api,
}) => {
  const menu = api.menus[0];
  const [, , wednesday] = menu.days;
  const current = wednesday.meals[1];
  const duplicate = { ...meals[2], meal_types: ["breakfast", "dinner", "lunch"] };
  const libraryOnly = { ...soup, id: 5, name: "Ensalada de jalapeño", meal_types: ["lunch"] };
  api.meals = [meals[0], meals[1], duplicate, soup, libraryOnly];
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
  await expect(picker.getByText(`Current: ${current.name}`, { exact: true })).toBeVisible();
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
  await picker.getByRole("button", { name: "Close", exact: true }).click();
  await expect(opener).toBeFocused();
  expect(api.unusedMealReplacements).toHaveLength(0);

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
    assignmentId: current.assignment_id,
    language: "en",
    body: { expected_meal_id: current.id, meal_id: soup.id },
  };

  try {
    await confirm.click();
    await expect.poll(() => api.unusedMealReplacements).toEqual([request]);
    await expect(picker.getByText("Replacing meal…")).toBeVisible();
    await expect(confirm).toBeDisabled();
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
    expect(api.unusedMealReplacements).toEqual([request, request]);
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
    picker.getByText("The schedule changed. Choose a recipe or roll again."),
  ).toBeVisible();
  await expect(picker.getByText(`Current: ${changed.name}`, { exact: true })).toBeVisible();
  await expect(recipe).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  expect(api.reads["/menus/2"]).toBeGreaterThan(reads);
  expect(api.unusedMealReplacements[0].body).toEqual({
    expected_meal_id: slot.id,
    meal_id: candidate.id,
  });

  delete api.mealAssignmentError;
  await recipe.click();
  await confirm.click();
  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(
    dayCard(page, "Tuesday").getByRole("button", { name: `View ${tea}: ${candidate.name}` }),
  ).toBeVisible();
  expect(api.unusedMealReplacements[1]).toEqual({
    id: archive.id,
    assignmentId: slot.assignment_id,
    language: "en",
    body: { expected_meal_id: changed.id, meal_id: candidate.id },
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
    await picker.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Replace Tuesday lunch", exact: true }),
    ).toHaveCount(0);
    expect(api.unusedMealReplacements).toHaveLength(1);
  });
}

test("offers a retry when candidates fail to load and shows an empty pool", async ({
  page,
  api,
}) => {
  const menu = api.menus[0];
  const assignmentId = menu.days[1].meals[1].assignment_id;
  const candidatesPath = `/menus/${menu.id}/meal_assignments/${assignmentId}/replacement_candidates`;
  let finishLoad!: () => void;
  api.readBarriers[candidatesPath] = new Promise<void>((resolve) => {
    finishLoad = resolve;
  });
  api.readErrors[candidatesPath] = "Candidates unavailable";
  await page.goto("/");
  await page.getByRole("button", { name: "Edit menu" }).click();
  expect(api.reads[candidatesPath] ?? 0).toBe(0);
  const { picker, confirm } = await openPicker(page, "Replace Tuesday lunch");

  try {
    await expect(picker.getByText("Loading recipes…")).toBeVisible();
    await expect(confirm).toBeDisabled();
  } finally {
    finishLoad();
  }
  await expect(picker.getByText("Could not check which recipes are unused.")).toBeVisible();
  const readsBeforeRetry = api.reads[candidatesPath];
  delete api.readErrors[candidatesPath];
  await picker.getByRole("button", { name: "Try again" }).click();
  await expect(picker.getByText("No unused meals are available for this slot.")).toBeVisible();
  await expect(picker.getByRole("button", { name: "I’m feeling lucky" })).toHaveCount(0);
  await expect(confirm).toBeDisabled();
  expect(api.reads[candidatesPath]).toBe(readsBeforeRetry + 1);
});

for (const labels of [
  {
    locale: "en",
    edit: "Edit menu",
    title: "Replace Tuesday lunch",
    search: "Search recipes",
    lucky: "I’m feeling lucky",
    confirm: "Replace meal",
    close: "Close",
    selected: "Selected",
    done: "Done",
  },
  {
    locale: "es",
    edit: "Editar menú",
    title: "Reemplazar comida del martes",
    search: "Buscar recetas",
    lucky: "Probar suerte",
    confirm: "Reemplazar comida",
    close: "Cerrar",
    selected: "Selección",
    done: "Listo",
  },
]) {
  test(
    `fits the ${labels.locale} replacement picker and row controls at narrow widths`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      if (page.viewportSize()?.width === 320) {
        await page.setViewportSize({ width: 320, height: 640 });
      }
      const longName = "Calabacitas con elote, queso fresco y salsa de tomates asados";
      api.menus[0].days[1].meals[1].name = longName;
      api.meals.push(
        ...Array.from({ length: 12 }, (_, index) => ({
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
      const dice = picker.getByRole("button", { name: labels.lucky, exact: true });
      const confirm = picker.getByRole("button", { name: labels.confirm, exact: true });
      const close = picker.getByRole("button", { name: labels.close, exact: true });
      await expect(search).toBeInViewport();
      await expect(dice).toBeInViewport();
      await expect(confirm).toBeInViewport();
      await expect(close).toBeInViewport();
      const recipes = picker.getByRole("radiogroup");
      await expect(recipes.getByRole("radio")).toHaveCount(12);
      await expect(recipes.getByRole("radio").first()).toBeVisible();
      expect(await picker.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        await picker.evaluate((element) => element.clientWidth),
      );
      const searchBounds = (await search.boundingBox())!;
      const diceBounds = (await dice.boundingBox())!;
      expect(diceBounds.y + diceBounds.height / 2).toBeCloseTo(
        searchBounds.y + searchBounds.height / 2,
      );
      expect(diceBounds.x).toBeGreaterThanOrEqual(searchBounds.x + searchBounds.width);
      const viewport = page.viewportSize()!;
      if (viewport.width === 320) {
        const lastRecipe = recipes.getByRole("radio").last();
        await expect(lastRecipe).not.toBeInViewport();
        await lastRecipe.scrollIntoViewIfNeeded();
        await expect(lastRecipe).toBeInViewport();
        await expect(search).toBeInViewport({ ratio: 1 });
        await expect(confirm).toBeInViewport({ ratio: 1 });
        expect((await confirm.boundingBox())!.width).toBeCloseTo(
          diceBounds.x + diceBounds.width - searchBounds.x,
        );
        await expect
          .poll(async () => {
            const box = (await picker.boundingBox())!;
            return Math.max(Math.abs(box.y), Math.abs(box.y + box.height - viewport.height));
          })
          .toBeLessThanOrEqual(2);
        const confirmTop = (await confirm.boundingBox())!.y;
        const closeTop = (await close.boundingBox())!.y;
        await search.focus();
        await search.evaluate((element) => {
          const visible = window.visualViewport!;
          Object.defineProperties(visible, {
            height: { configurable: true, value: 260 },
            offsetTop: { configurable: true, value: 24 },
          });
          visible.dispatchEvent(new Event("resize"));
          element.addEventListener(
            "blur",
            () => {
              Reflect.deleteProperty(visible, "height");
              Reflect.deleteProperty(visible, "offsetTop");
              visible.dispatchEvent(new Event("resize"));
            },
            { once: true },
          );
        });

        await search.fill("no matching recipe");
        await expect(recipes).toHaveCount(0);
        await expect(search).toBeFocused();
        await expect
          .poll(async () => {
            const box = (await picker.boundingBox())!;
            return Math.max(Math.abs(box.y), Math.abs(box.y + box.height - viewport.height));
          })
          .toBeLessThanOrEqual(2);
        expect((await confirm.boundingBox())!.y).toBeCloseTo(confirmTop);
        expect((await close.boundingBox())!.y).toBeCloseTo(closeTop);
      }

      await search.fill(`${longName} 9`);
      const match = picker.getByRole("radio", { name: `${longName} 9` });
      await search.press("Enter");
      await expect(match).toBeFocused();
      await expect(confirm).toBeDisabled();
      await match.press("Space");
      await expect(confirm).toBeEnabled();
      const selection = picker.getByText(`${labels.selected}: ${longName} 9`, { exact: true });
      await expect(selection).toBeInViewport({ ratio: 1 });
      expect(
        await selection.evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
      await close.click();
      await expect(opener).toBeFocused();
      const bounds = (await opener.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
      await expect(page.getByRole("button", { name: labels.done, exact: true })).toBeInViewport();
      expect(api.unusedMealReplacements).toHaveLength(0);
    },
  );
}
