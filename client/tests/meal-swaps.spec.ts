import type { Locator, Page } from "@playwright/test";

import type { MealSwapAssignments, Menu, ScheduledMeal } from "../src/types";
import { expect, navigateTo, test } from "./fixtures/app";
import { copyScheduledDay, meals } from "./fixtures/data";

function dayCard(page: Page, day: string) {
  return page.getByRole("article").filter({
    has: page.getByRole("heading", { name: day, exact: true }),
  });
}

function handle(page: Page, meal: ScheduledMeal, day: string, type: string) {
  return page
    .getByRole("button", { name: `Swap ${meal.name}, ${day}, ${type}`, exact: true })
    .or(swapHere(page, meal, day, type));
}

function swapHere(page: Page, meal: ScheduledMeal, day: string, type: string) {
  return page.getByRole("button", {
    name: `Swap here with ${meal.name}, ${day}, ${type}`,
    exact: true,
  });
}

function editMenu(page: Page) {
  return page.getByRole("button", { name: "Edit menu", exact: true });
}

function recipeButton(page: Page, day: string, meal: ScheduledMeal, type: string) {
  return dayCard(page, day).getByRole("button", { name: `View ${type}: ${meal.name}` });
}

async function expectSwapAnnouncement(day: Locator, message: string | RegExp) {
  const status = day.getByRole("status").filter({ hasText: message });
  await expect(status).toHaveText(message);
  await expect(status).toHaveCSS("clip", "rect(0px, 0px, 0px, 0px)");
}

function swapEntries(source: ScheduledMeal, destination: ScheduledMeal): MealSwapAssignments {
  return [
    { assignment_id: source.assignment_id!, expected_meal_id: source.id, meal_id: destination.id },
    {
      assignment_id: destination.assignment_id!,
      expected_meal_id: destination.id,
      meal_id: source.id,
    },
  ];
}

test(
  "pairs the edit control with the weekly menu header",
  { tag: "@responsive" },
  async ({ page }) => {
    async function expectEditBeside(anchor: Locator) {
      const edit = editMenu(page);
      await expect(edit).toBeVisible();
      const anchorBox = (await anchor.boundingBox())!;
      const editBox = (await edit.boundingBox())!;
      expect(editBox.x).toBeGreaterThanOrEqual(anchorBox.x + anchorBox.width);
      expect(editBox.y).toBeLessThan(anchorBox.y + anchorBox.height);
      expect(editBox.x + editBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }

    await page.goto("/");
    const week = page.getByRole("region", { name: "This week" });
    await expectEditBeside(week.getByRole("heading", { name: "This week" }));
    await editMenu(page).click();
    const editing = page.getByRole("group", { name: "Edit menu" });
    await expect(editing.getByRole("link")).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const done = editing.getByRole("button", { name: "Done", exact: true });
    await expect(done).toBeInViewport();
    await done.click();
    await expect(editing).toHaveCount(0);
    await navigateTo(page, "Saved Menus");
    await expect(page.getByRole("heading", { name: "Saved Menus", exact: true })).toBeVisible();
    await expectEditBeside(page.getByRole("link", { name: "Shopping list" }));
    await chooseLanguage(page, "Español");
    await page.getByRole("button", { name: "Editar menú", exact: true }).click();
    const spanishEditor = page.getByRole("group", { name: "Editar menú" });
    await expect(
      spanishEditor.getByRole("button", { name: "Listo", exact: true }),
    ).toBeInViewport();
    await expect(spanishEditor.getByRole("link")).toHaveCount(0);
  },
);

test.describe("Phase 4 desktop drag", () => {
  test.beforeEach(({ api }) => {
    const [monday, tuesday, wednesday] = api.menus[0].days;
    monday.meals = monday.meals.slice(0, 2);
    tuesday.meals = [
      { ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" },
      tuesday.meals[1],
    ];
    wednesday.meals = [{ ...wednesday.meals[1], id: 4, name: "Sopa de fideo" }];
  });

  async function beginDrag(page: Page, source: Locator) {
    await source.scrollIntoViewIfNeeded();
    const box = (await source.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 12, y, { steps: 3 });
    await expect(
      page.getByRole("status").filter({ hasText: "Release over an outlined meal" }),
    ).toBeAttached();
    return { x, y };
  }

  async function moveTo(page: Page, target: Locator) {
    const box = (await target.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  }

  test("drops over a recipe row, saves one reciprocal pair, and consumes the drag click", async ({
    page,
    api,
  }) => {
    const menu = api.menus[0];
    const source = menu.days[0].meals[0];
    const destination = menu.days[1].meals[0];
    let confirmSwap!: () => void;
    api.mealAssignmentBarrier = new Promise<void>((resolve) => {
      confirmSwap = resolve;
    });

    await page.goto("/");
    const sourceHandle = handle(page, source, "Monday", "Breakfast");
    const sourceRecipe = recipeButton(page, "Monday", source, "Breakfast");
    const destinationRecipe = recipeButton(page, "Tuesday", destination, "Breakfast");
    const nextRecipe = recipeButton(page, "Monday", menu.days[0].meals[1], "Lunch");
    await expect(sourceRecipe).toBeVisible();
    await expect(sourceHandle).toHaveCount(0);
    await editMenu(page).click();
    await sourceHandle.click();
    await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(sourceHandle).toHaveCount(0);
    expect(api.mealAssignmentSaves).toHaveLength(0);
    await editMenu(page).click();
    await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");

    const sourcePosition = (await sourceRecipe.boundingBox())!;
    const nextPosition = await nextRecipe.boundingBox();
    const rowBeforeDrop = await destinationRecipe.boundingBox();
    await beginDrag(page, sourceHandle);
    await moveTo(page, destinationRecipe);
    await expect(destinationRecipe.locator("..")).toHaveCSS("outline-style", "solid");
    await expect
      .poll(async () => (await sourceRecipe.boundingBox())?.x ?? 0)
      .toBeGreaterThan(sourcePosition.x + sourcePosition.width);
    expect(await sourceRecipe.boundingBox()).toMatchObject({
      width: sourcePosition.width,
      height: sourcePosition.height,
    });
    expect(await nextRecipe.boundingBox()).toEqual(nextPosition);
    expect(await destinationRecipe.boundingBox()).toEqual(rowBeforeDrop);
    await page.mouse.up();
    await expect
      .poll(() => api.mealAssignmentSaves)
      .toEqual([
        { id: menu.id, language: "en", body: { assignments: swapEntries(source, destination) } },
      ]);
    await expectSwapAnnouncement(dayCard(page, "Tuesday"), "Saving meal swap…");
    await expect(destinationRecipe).toBeVisible();
    await expect.poll(() => sourceRecipe.boundingBox()).toEqual(sourcePosition);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Swap /, pressed: true })).toHaveCount(0);

    confirmSwap();
    await expect(recipeButton(page, "Tuesday", source, "Breakfast")).toBeVisible();
    await expect(recipeButton(page, "Monday", destination, "Breakfast")).toBeVisible();
    const updatedHandle = handle(page, source, "Tuesday", "Breakfast");
    await updatedHandle.click();
    await expect(updatedHandle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(updatedHandle).toBeFocused();
    await expect(updatedHandle).toHaveAttribute("aria-pressed", "false");
    await recipeButton(page, "Tuesday", source, "Breakfast").click();
    await expect(page.getByRole("dialog", { name: source.name })).toBeVisible();
    expect(api.mealAssignmentSaves).toHaveLength(1);
  });

  for (const target of [
    "source handle",
    "same day",
    "incompatible slot",
    "gap",
    "Escape",
    "pointer cancellation",
  ] as const) {
    test(`leaves the schedule in place after ${target}`, async ({ page, api }) => {
      const [monday, tuesday] = api.menus[0].days;
      const [source, mondayLunch] = monday.meals;
      const [destination, tuesdayLunch] = tuesday.meals;
      const sourceHandle = handle(page, source, "Monday", "Breakfast");
      const destinationRecipe = recipeButton(page, "Tuesday", destination, "Breakfast");

      await page.goto("/");
      await editMenu(page).click();
      const origin = await beginDrag(page, sourceHandle);
      await moveTo(page, destinationRecipe);

      switch (target) {
        case "source handle":
          await page.mouse.move(origin.x, origin.y);
          break;
        case "same day":
          await moveTo(page, recipeButton(page, "Monday", mondayLunch, "Lunch"));
          break;
        case "incompatible slot":
          await moveTo(page, recipeButton(page, "Tuesday", tuesdayLunch, "Lunch"));
          break;
        case "gap": {
          const upper = (await destinationRecipe.boundingBox())!;
          const lower = (await recipeButton(page, "Tuesday", tuesdayLunch, "Lunch").boundingBox())!;
          expect(lower.y).toBeGreaterThan(upper.y + upper.height);
          await page.mouse.move(upper.x + upper.width / 2, (upper.y + upper.height + lower.y) / 2);
          break;
        }
        case "Escape":
          await page.keyboard.press("Escape");
          break;
        case "pointer cancellation":
          await page
            .locator("body")
            .dispatchEvent("pointercancel", { pointerId: 1, bubbles: true });
          break;
      }
      await page.mouse.up();

      await expectSwapAnnouncement(dayCard(page, "Monday"), "Swap canceled.");
      await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      await expect(destinationRecipe).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
      expect(api.mealAssignmentSaves).toHaveLength(0);
    });
  }

  test("discards the drag when Saved Menus changes weeks", async ({ page, api }) => {
    const menu = api.menus[0];
    const older = { ...menu, id: 2, from: "2026-10-12", to: "2026-10-18" };
    older.days = menu.days.map((day) => copyScheduledDay(day, older.id));
    api.menus.push(older);
    const source = menu.days[0].meals[0];
    const destination = menu.days[1].meals[0];

    await page.goto("/saved-menus");
    await editMenu(page).click();
    await beginDrag(page, handle(page, source, "Monday", "Breakfast"));
    await moveTo(page, recipeButton(page, "Tuesday", destination, "Breakfast"));
    const weekButton = page.getByRole("button", { name: /Oct 12.*Oct 18/ });
    await weekButton.focus();
    await page.keyboard.press("Enter");
    await expect(weekButton).toHaveAttribute("aria-current", "true");
    const olderDestination = recipeButton(page, "Tuesday", destination, "Breakfast");
    await expect(olderDestination).toBeVisible();
    await moveTo(page, olderDestination);
    await page.mouse.up();

    await expect(page.getByText("Release over an outlined meal to swap.")).toHaveCount(0);
    await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
    await expect(olderDestination).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(handle(page, source, "Monday", "Breakfast")).toHaveCount(0);
    await editMenu(page).click();
    await handle(page, source, "Monday", "Breakfast").click();
    await expect(handle(page, source, "Monday", "Breakfast")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(api.mealAssignmentSaves).toHaveLength(0);
  });
});

async function chooseLanguage(page: Page, language: "English" | "Español") {
  await page.getByRole("button", { name: /^(Menu|Menú)$/ }).click();
  await page
    .getByRole("group", { name: /Language|Idioma/ })
    .getByRole("button", { name: language, exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: /Navigation menu|Menú de navegación/ }),
  ).toBeHidden();
}

test("confirms a Home swap across screens and locales without changing shopping checks", async ({
  page,
  api,
}) => {
  const menu = api.menus[0];
  const [monday, tuesday, wednesday] = menu.days;
  const source = { ...wednesday.meals[0], meal_types: ["Afternoon tea"] };
  const destination = {
    ...monday.meals[2],
    meal_type_id: 4,
    meal_type: "Afternoon tea",
    meal_types: ["breakfast"],
  };
  monday.meals = [destination];
  tuesday.meals = [];
  wednesday.meals = [source];
  const english = "English generation notice";
  const spanish = "Aviso de generación en español";
  api.localizedMenus.en = [{ ...structuredClone(menu), generation_notices: [english] }];
  api.localizedMenus.es = [{ ...structuredClone(menu), generation_notices: [spanish] }];
  let confirmSwap!: () => void;
  api.mealAssignmentBarrier = new Promise<void>((resolve) => {
    confirmSwap = resolve;
  });

  const hero = page.getByRole("region", { name: "Today’s menu" });
  const todayOriginal = hero.getByRole("button", { name: `View Breakfast: ${source.name}` });
  const todayUpdated = hero.getByRole("button", { name: `View Breakfast: ${destination.name}` });

  await page.goto("/");
  await expect(page.getByText(english)).toBeVisible();
  await chooseLanguage(page, "Español");
  await expect(page.getByText(spanish)).toBeVisible();
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Menús guardados", exact: true })
    .click();
  await expect(page).toHaveURL("/saved-menus");
  await expect(page.getByText(spanish)).toBeVisible();
  await chooseLanguage(page, "English");
  await expect(page.getByText(english)).toBeVisible();
  await navigateTo(page, "My menu");

  const opensShopping = page.getByRole("link", { name: "Shopping list", exact: true });
  const checked = page.getByRole("checkbox", { name: /Egg/ });
  const egg = page.getByRole("button", { name: "Egg", exact: true });
  const ingredientUsage = page.getByRole("dialog", { name: "Meals with Egg" });
  const weekdays = ingredientUsage.getByRole("button", { name: source.name, exact: true });
  await opensShopping.click();
  await page.getByRole("button", { name: "Start shopping", exact: true }).click();
  await checked.check();
  await expect(checked).toBeEnabled();
  await egg.click();
  await expect(weekdays).toContainText("Wednesday");
  await ingredientUsage.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("link", { name: "Back to menus", exact: true }).click();

  const homeReads = api.reads["/menus/home"];
  const detailReads = api.reads["/menus/1"];
  await editMenu(page).click();
  await handle(page, source, "Wednesday", "Breakfast").click();
  await expect(handle(page, source, "Wednesday", "Breakfast")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await handle(page, destination, "Monday", "Afternoon tea").click();
  await expect
    .poll(() => api.mealAssignmentSaves)
    .toEqual([
      { id: menu.id, language: "en", body: { assignments: swapEntries(source, destination) } },
    ]);
  await expectSwapAnnouncement(dayCard(page, "Monday"), "Saving meal swap…");
  await expect(todayOriginal).toBeVisible();
  await expect(todayUpdated).toHaveCount(0);
  await expect(recipeButton(page, "Monday", destination, "Afternoon tea")).toBeVisible();

  await navigateTo(page, "Saved Menus");
  await expectSwapAnnouncement(dayCard(page, "Monday"), "Saving meal swap…");
  await editMenu(page).click();
  await expect(handle(page, source, "Wednesday", "Breakfast")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Replace Wednesday breakfast" })).toBeDisabled();
  await expect(handle(page, destination, "Monday", "Afternoon tea")).toBeDisabled();
  await handle(page, source, "Wednesday", "Breakfast").click({ force: true });
  await handle(page, destination, "Monday", "Afternoon tea").click({ force: true });
  await recipeButton(page, "Monday", destination, "Afternoon tea").click();
  const preview = page.getByRole("dialog", { name: destination.name });
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(recipeButton(page, "Wednesday", source, "Breakfast")).toBeVisible();
  expect(api.mealAssignmentSaves).toHaveLength(1);

  confirmSwap();
  await expect(recipeButton(page, "Wednesday", destination, "Breakfast")).toBeVisible();
  await expect(recipeButton(page, "Monday", source, "Afternoon tea")).toBeVisible();
  await expect(page.getByText(english)).toBeVisible();
  await chooseLanguage(page, "Español");
  await expect(page.getByText(spanish)).toBeVisible();
  await expect(page.getByText(english)).toHaveCount(0);
  await expect(
    dayCard(page, "Miércoles").getByRole("button", {
      name: `Ver Desayuno: ${destination.name}`,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  await page.getByRole("link", { name: "Mi menú", exact: true }).click();
  await expect(page.getByText(spanish)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Menú de hoy" }).getByRole("button", {
      name: `Ver Desayuno: ${destination.name}`,
    }),
  ).toBeVisible();
  await chooseLanguage(page, "English");
  await expect(todayUpdated).toBeVisible();
  await expect(page.getByText(english)).toBeVisible();

  await opensShopping.click();
  await expect(checked).toBeChecked();
  await egg.click();
  await expect(weekdays).toContainText("Monday");
  await expect(weekdays).not.toContainText("Wednesday");
  expect(api.mealAssignmentSaves).toHaveLength(1);
  expect(api.reads["/menus/home"]).toBe(homeReads);
  expect(api.reads["/menus/1"]).toBe(detailReads);
});

test.describe("touch swaps", () => {
  test.use({ hasTouch: true });

  test("drags from a grip to swap two meals by touch", async ({ page, api }) => {
    const menu = api.menus[0];
    const [monday, tuesday] = menu.days;
    monday.meals = [monday.meals[0]];
    tuesday.meals = [{ ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" }];
    const [source] = monday.meals;
    const [destination] = tuesday.meals;

    await page.goto("/");
    await editMenu(page).tap();
    const grip = handle(page, source, "Monday", "Breakfast");
    await grip.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const start = (await grip.boundingBox())!;
    const destinationRow = recipeButton(page, "Tuesday", destination, "Breakfast");
    const target = (await destinationRow.boundingBox())!;
    const origin = { x: start.x + start.width / 2, y: start.y + start.height / 2 };
    const landing = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
    const touch = await page.context().newCDPSession(page);
    try {
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [origin] });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ ...origin, x: origin.x + 16 }],
      });
      await expect(
        page.getByRole("status").filter({ hasText: "Release over an outlined meal" }),
      ).toBeAttached();
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [landing] });
      await expect(destinationRow.locator("..")).toHaveCSS("outline-style", "solid");
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect
        .poll(() => api.mealAssignmentSaves)
        .toEqual([
          { id: menu.id, language: "en", body: { assignments: swapEntries(source, destination) } },
        ]);
      await expect(recipeButton(page, "Tuesday", source, "Breakfast")).toBeVisible();
    } finally {
      await touch.detach();
    }
  });

  test("seeds the archive from the confirmed Home swap while its first read is pending", async ({
    page,
    api,
  }) => {
    const [monday, tuesday, wednesday] = api.menus[0].days;
    monday.meals = [monday.meals[0]];
    tuesday.meals = [{ ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" }];
    wednesday.meals = [];
    const [source] = monday.meals;
    const [destination] = tuesday.meals;
    let confirmSwap!: () => void;
    let finishRead!: () => void;
    api.mealAssignmentBarrier = new Promise<void>((resolve) => {
      confirmSwap = resolve;
    });
    api.readBarriers["/menus/1"] = new Promise<void>((resolve) => {
      finishRead = resolve;
    });

    await page.goto("/");
    const sourceHandle = handle(page, source, "Monday", "Breakfast");
    await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
    await expect(sourceHandle).toHaveCount(0);
    await editMenu(page).tap();
    await expect(sourceHandle).toBeVisible();
    const legend = page.getByRole("group", { name: "Edit menu" });
    await expect(legend.getByText("Tap or drag to swap")).toBeVisible();
    await expect(legend.getByText("Replace meal", { exact: true })).toBeVisible();
    await expect(legend.getByText("Changes save as you go.")).toBeVisible();
    const handleBox = await sourceHandle.boundingBox();
    const recipeBox = await recipeButton(page, "Monday", source, "Breakfast").boundingBox();
    expect(handleBox!.height).toBeGreaterThanOrEqual(44);
    expect(handleBox!.width).toBeGreaterThanOrEqual(44);
    expect(handleBox!.x + handleBox!.width).toBeLessThanOrEqual(recipeBox!.x);
    await sourceHandle.tap();
    await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
    const editing = page.getByRole("group", { name: "Edit menu" });
    await expect(editing.getByText("Choose Swap here on another day.")).toBeVisible();
    await expect(editing.getByText(`Monday · ${source.name}`)).toBeVisible();
    await editing.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
    await sourceHandle.tap();
    const swapDestination = swapHere(page, destination, "Tuesday", "Breakfast");
    await expect(swapDestination).toHaveText("Swap here");
    await swapDestination.tap();
    await expect.poll(() => api.mealAssignmentSaves).toHaveLength(1);
    await expect(editing.getByText("Saving meal swap…")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await navigateTo(page, "Saved Menus");
    await expect.poll(() => api.reads["/menus/1"]).toBe(1);

    try {
      confirmSwap();
      await expect(recipeButton(page, "Tuesday", source, "Breakfast")).toBeVisible();
      await expect(recipeButton(page, "Monday", destination, "Breakfast")).toBeVisible();
      expect(api.reads["/menus/1"]).toBe(1);
    } finally {
      finishRead();
    }
  });
});

test("uses Enter and Space to swap an older week and restores focus on cancellation and save", async ({
  page,
  api,
}) => {
  const older = { ...api.menus[0], id: 2, from: "2026-10-12", to: "2026-10-18" };
  const [monday, tuesday] = older.days;
  older.days = [
    copyScheduledDay({ ...monday, meals: [monday.meals[0]] }, older.id),
    copyScheduledDay(
      {
        ...tuesday,
        meals: [{ ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" }],
      },
      older.id,
    ),
  ];
  api.menus.push(older);
  const source = older.days[0].meals[0];
  const destination = older.days[1].meals[0];
  const sourceHandle = handle(page, source, "Monday", "Breakfast");
  const destinationAction = swapHere(page, destination, "Tuesday", "Breakfast");

  await page.goto("/saved-menus");
  await page.getByRole("button", { name: /Oct 12.*Oct 18/ }).click();
  await editMenu(page).focus();
  await page.keyboard.press("Enter");
  await sourceHandle.focus();
  await page.keyboard.press("Enter");
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
  const editing = page.getByRole("group", { name: "Edit menu" });
  await expect(editing.getByText("Choose Swap here on another day.")).toBeVisible();
  await expectSwapAnnouncement(dayCard(page, "Monday"), /selected\. Choose Swap here/);

  await recipeButton(page, "Tuesday", destination, "Breakfast").press("Enter");
  const preview = page.getByRole("dialog", { name: destination.name });
  await expect(preview).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
  expect(api.mealAssignmentSaves).toHaveLength(0);

  await destinationAction.focus();
  await page.keyboard.press("Escape");
  await expect(sourceHandle).toBeFocused();
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
  await expectSwapAnnouncement(dayCard(page, "Monday"), "Swap canceled.");

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
  expect(api.mealAssignmentSaves).toHaveLength(0);

  await page.keyboard.press("Space");
  await destinationAction.focus();
  await page.keyboard.press("Space");
  await expectSwapAnnouncement(dayCard(page, "Tuesday"), "Meals swapped.");
  await expect(recipeButton(page, "Tuesday", source, "Breakfast")).toBeFocused();
  await expect(recipeButton(page, "Monday", destination, "Breakfast")).toBeVisible();
  expect(api.mealAssignmentSaves).toEqual([
    { id: older.id, language: "en", body: { assignments: swapEntries(source, destination) } },
  ]);
  await navigateTo(page, "My menu");
  await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
});

const invalidPairs = [
  "same day",
  "same recipe",
  "incompatible source slot",
  "incompatible destination slot",
  "duplicate in the source day",
  "duplicate in the destination day",
] as const;

for (const reason of invalidPairs) {
  test(`blocks a swap with ${reason}`, async ({ page, api }) => {
    const menu = api.menus[0];
    const source = {
      ...meals[0],
      meal_types:
        reason === "incompatible destination slot" ? ["breakfast"] : ["breakfast", "lunch"],
      meal_type: "breakfast",
      meal_type_id: 1,
    };
    const candidateRecipe = reason === "same recipe" ? source : meals[1];
    const candidateTags = reason === "incompatible source slot" ? ["dinner"] : ["breakfast"];
    const candidate = {
      ...candidateRecipe,
      meal_types: candidateTags,
      meal_type: "lunch",
      meal_type_id: 2,
    };
    const valid = {
      ...meals[2],
      meal_types: ["breakfast"],
      meal_type: "breakfast",
      meal_type_id: 1,
    };
    const alternative = {
      ...meals[2],
      id: 4,
      name: "Extra recipe",
      meal_types: ["lunch"],
      meal_type: candidateTags[0],
      meal_type_id: candidateTags[0] === "breakfast" ? 1 : 3,
    };
    const candidateDay = reason === "same day" ? "Monday" : "Tuesday";
    menu.days = [
      {
        id: 1,
        weekday: "Monday",
        meals: [
          source,
          ...(reason === "same day" ? [candidate] : []),
          ...(reason === "duplicate in the source day" ? [meals[1]] : []),
        ],
      },
      {
        id: 2,
        weekday: "Tuesday",
        meals: [
          ...(reason === "same day" ? [] : [candidate]),
          ...(reason === "duplicate in the destination day" ? [meals[0]] : []),
        ],
      },
      { id: 3, weekday: "Wednesday", meals: [valid] },
      { id: 4, weekday: "Thursday", meals: [alternative] },
    ].map((day) => copyScheduledDay(day, menu.id));
    const expected = swapEntries(menu.days[0].meals[0], menu.days[2].meals[0]);

    await page.goto("/");
    await editMenu(page).click();
    const candidateHandle = handle(page, candidate, candidateDay, "Lunch");
    await expect(candidateHandle).toBeEnabled();
    await handle(page, source, "Monday", "Breakfast").click();
    await expect(candidateHandle).toBeDisabled();
    await candidateHandle.click({ force: true });
    await expect(handle(page, source, "Monday", "Breakfast")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await handle(page, valid, "Wednesday", "Breakfast").click();
    await expectSwapAnnouncement(dayCard(page, "Wednesday"), "Meals swapped.");
    expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([expected]);
  });
}

test.describe("Phase 3 swap recovery", () => {
  function breakfastPair(menu: Menu) {
    const [monday, tuesday] = menu.days;
    const source = monday.meals[0];
    const destination = { ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" };
    monday.meals = [source];
    tuesday.meals = [destination];
    menu.days = [monday, tuesday];
    return { source, destination };
  }

  function deferRead() {
    let finish!: () => void;
    const barrier = new Promise<void>((resolve) => {
      finish = resolve;
    });
    return { barrier, finish };
  }

  test("refreshes a conflicted schedule before allowing a new swap", async ({ page, api }) => {
    const [menu] = api.menus;
    const { source, destination } = breakfastPair(menu);
    const updated = { ...source, ...meals[1], meal_types: ["breakfast"] };
    const { barrier, finish } = deferRead();
    await page.goto("/saved-menus");
    await expect(editMenu(page)).toBeEnabled();
    await navigateTo(page, "My menu");
    await editMenu(page).click();
    const sourceHandle = handle(page, source, "Monday", "Breakfast");
    await expect(sourceHandle).toBeEnabled();
    const homeReads = api.reads["/menus/home"];
    const summariesReads = api.reads["/menus/summaries"];
    const detailPath = `/menus/${menu.id}`;
    const detailReads = api.reads[detailPath];
    api.mealAssignmentError = {
      status: 409,
      code: "stale_assignment",
      errors: { assignments: ["Stale recipe IDs"] },
    };
    api.readBarriers["/menus/home"] = barrier;
    menu.days[0].meals[0] = updated;

    try {
      await sourceHandle.click();
      await handle(page, destination, "Tuesday", "Breakfast").click();
      await expect.poll(() => api.reads["/menus/home"]).toBe(homeReads + 1);
      await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      await expect(recipeButton(page, "Tuesday", destination, "Breakfast")).toBeVisible();
      await expect(sourceHandle).toBeDisabled();
      expect(api.reads["/menus/summaries"]).toBe(summariesReads);
    } finally {
      finish();
    }

    const message = "This menu changed before the swap could be saved.";
    await expect(dayCard(page, "Tuesday").getByText(message)).toBeVisible();
    await expect(recipeButton(page, "Monday", updated, "Breakfast")).toBeVisible();
    await expect(recipeButton(page, "Monday", destination, "Breakfast")).toHaveCount(0);
    await expect(handle(page, updated, "Monday", "Breakfast")).toBeEnabled();

    await navigateTo(page, "Saved Menus");
    await expect.poll(() => api.reads[detailPath]).toBeGreaterThan(detailReads);
    api.mealAssignmentError = undefined;
    await editMenu(page).click();
    await handle(page, updated, "Monday", "Breakfast").click();
    await handle(page, destination, "Tuesday", "Breakfast").click();
    await expectSwapAnnouncement(dayCard(page, "Tuesday"), "Meals swapped.");
    expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([
      swapEntries(source, destination),
      swapEntries(updated, destination),
    ]);
  });

  test("refreshes a missing assignment and announces the failure in Spanish", async ({
    page,
    api,
  }) => {
    const [menu] = api.menus;
    const { source, destination } = breakfastPair(menu);
    await page.goto("/saved-menus");
    await expect(editMenu(page)).toBeEnabled();
    await chooseLanguage(page, "Español");
    await page.getByRole("button", { name: "Editar menú", exact: true }).click();
    const spanishHandle = (meal: ScheduledMeal, day: string) =>
      page.getByRole("button", {
        name: `Intercambiar ${meal.name}, ${day}, Desayuno`,
        exact: true,
      });
    const sourceHandle = spanishHandle(source, "Lunes");
    const destinationHandle = page.getByRole("button", {
      name: `Intercambiar aquí con ${destination.name}, Martes, Desayuno`,
      exact: true,
    });
    await expect(sourceHandle).toBeEnabled();
    const detailPath = `/menus/${menu.id}`;
    const detailReads = api.reads[detailPath];
    const summariesReads = api.reads["/menus/summaries"];
    api.mealAssignmentError = { status: 404, code: "assignment_not_found" };
    menu.days[1].meals = [];

    await sourceHandle.click();
    await destinationHandle.click();
    await expect(
      page.getByText(
        "No se pudo guardar el intercambio porque una de las comidas programadas ya no está en este menú.",
      ),
    ).toBeVisible();
    await expect(
      dayCard(page, "Lunes").getByRole("button", { name: new RegExp(source.name) }),
    ).toBeVisible();
    await expect(destinationHandle).toHaveCount(0);
    await expect(sourceHandle).toHaveCount(0);
    expect(api.reads[detailPath]).toBe(detailReads + 1);
    expect(api.reads["/menus/summaries"]).toBe(summariesReads + 1);
    expect(api.mealAssignmentSaves).toHaveLength(1);
    expect(api.mealAssignmentSaves[0].language).toBe("es");
  });

  test("keeps the missing-menu notice when Saved Menus selects a fallback week", async ({
    page,
    api,
  }) => {
    const [menu] = api.menus;
    const { source, destination } = breakfastPair(menu);
    const older = { ...menu, id: 2, from: "2026-10-12", to: "2026-10-18" };
    older.days = menu.days.map((day) => copyScheduledDay(day, older.id));
    api.menus.push(older);
    await page.goto("/");
    await expect(editMenu(page)).toBeEnabled();
    await navigateTo(page, "Saved Menus");
    await editMenu(page).click();
    const sourceHandle = handle(page, source, "Monday", "Breakfast");
    await expect(sourceHandle).toBeEnabled();
    const { barrier, finish } = deferRead();
    const summariesReads = api.reads["/menus/summaries"];
    const homeReads = api.reads["/menus/home"];
    const detailPath = `/menus/${menu.id}`;
    const detailReads = api.reads[detailPath];
    api.readBarriers["/menus/summaries"] = barrier;
    api.mealAssignmentError = { status: 404, code: "menu_not_found" };
    api.menus = [older];

    try {
      await sourceHandle.click();
      await handle(page, destination, "Tuesday", "Breakfast").click();
      await expect.poll(() => api.reads["/menus/summaries"]).toBe(summariesReads + 1);
      await expect(page.getByText(`Menu with id ${menu.id} not found`)).toBeVisible();
      await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      await expect(sourceHandle).toBeDisabled();
    } finally {
      finish();
    }

    await expect(page.getByRole("button", { name: /Oct 12.*Oct 18/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(editMenu(page)).toBeEnabled();
    await expect(
      page.getByText("Could not save the swap because this menu is no longer available."),
    ).toBeVisible();
    expect(api.reads[detailPath]).toBe(detailReads + 1);
    expect(api.reads[`/menus/${older.id}`]).toBe(1);
    await navigateTo(page, "My menu");
    await expect(
      page.getByRole("heading", { name: "Nothing planned for this week." }),
    ).toBeVisible();
    expect(api.reads["/menus/home"]).toBeGreaterThan(homeReads);
    expect(api.mealAssignmentSaves).toHaveLength(1);
  });

  for (const { status, errors, message } of [
    {
      status: 422,
      errors: "The two meals could not be swapped.",
      message: "The two meals could not be swapped.",
    },
    { status: 500, errors: "", message: "Could not save the meal swap." },
  ]) {
    test(`keeps the schedule available after an ordinary ${status} save failure`, async ({
      page,
      api,
    }) => {
      const { source, destination } = breakfastPair(api.menus[0]);
      api.mealAssignmentError = { status, errors };
      await page.goto("/");
      await editMenu(page).click();
      const sourceHandle = handle(page, source, "Monday", "Breakfast");
      const destinationHandle = handle(page, destination, "Tuesday", "Breakfast");
      await expect(sourceHandle).toBeEnabled();
      const reads = { ...api.reads };
      await sourceHandle.click();
      await destinationHandle.click();
      await expect(dayCard(page, "Tuesday").getByText(message, { exact: true })).toBeVisible();
      await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      await expect(recipeButton(page, "Tuesday", destination, "Breakfast")).toBeVisible();
      await expect(sourceHandle).toBeEnabled();
      expect(api.reads).toEqual(reads);
      expect(api.mealAssignmentSaves).toHaveLength(1);
      api.mealAssignmentError = undefined;
      await sourceHandle.click();
      await destinationHandle.click();
      await expectSwapAnnouncement(dayCard(page, "Tuesday"), "Meals swapped.");
      expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([
        swapEntries(source, destination),
        swapEntries(source, destination),
      ]);
    });
  }

  for (const screen of ["Home", "Saved Menus"]) {
    test(`keeps swapping disabled on ${screen} until a failed recovery read succeeds`, async ({
      page,
      api,
    }) => {
      const [menu] = api.menus;
      const { source, destination } = breakfastPair(menu);
      const home = screen === "Home";
      const path = home ? "/menus/home" : `/menus/${menu.id}`;
      await page.goto(home ? "/" : "/saved-menus");
      await editMenu(page).click();
      const sourceHandle = handle(page, source, "Monday", "Breakfast");
      const destinationHandle = handle(page, destination, "Tuesday", "Breakfast");
      await expect(sourceHandle).toBeEnabled();
      const initialReads = api.reads[path];
      api.mealAssignmentError = { status: 409, code: "stale_assignment" };
      api.readErrors[path] = "Read unavailable";
      await sourceHandle.click();
      await destinationHandle.click();
      await expect(
        page.getByText("This menu changed before the swap could be saved."),
      ).toBeVisible();
      await expect(
        page.getByText(
          home
            ? "We couldn’t refresh your menu. Your last loaded plan is still here."
            : "Read unavailable",
        ),
      ).toBeVisible();
      await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      await expect(recipeButton(page, "Tuesday", destination, "Breakfast")).toBeVisible();
      await expect(sourceHandle).toBeDisabled();
      expect(api.reads[path]).toBe(initialReads + 1);

      const { barrier, finish } = deferRead();
      api.readBarriers[path] = barrier;
      delete api.readErrors[path];
      try {
        await page.getByRole("button", { name: "Try again", exact: true }).click();
        await expect.poll(() => api.reads[path]).toBe(initialReads + 2);
        await expect(sourceHandle).toBeDisabled();
        await expect(recipeButton(page, "Monday", source, "Breakfast")).toBeVisible();
      } finally {
        finish();
      }
      await expect(sourceHandle).toBeEnabled();
      expect(api.mealAssignmentSaves).toHaveLength(1);
    });
  }
});
