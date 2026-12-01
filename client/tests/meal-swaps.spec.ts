import type { Page } from "@playwright/test";

import type { MealSwapAssignments, ScheduledMeal } from "../src/types";
import { expect, navigateTo, test } from "./fixtures/app";
import { copyScheduledDay, meals } from "./fixtures/data";

function dayCard(page: Page, day: string) {
  return page.getByRole("article").filter({
    has: page.getByRole("heading", { name: day, exact: true }),
  });
}

function handle(page: Page, meal: ScheduledMeal, day: string, type: string) {
  return page.getByRole("button", { name: `Swap ${meal.name}, ${day}, ${type}`, exact: true });
}

function recipeButton(page: Page, day: string, meal: ScheduledMeal, type: string) {
  return dayCard(page, day).getByRole("button", { name: `View ${type}: ${meal.name}` });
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
  api.mealSwapBarrier = new Promise<void>((resolve) => {
    confirmSwap = resolve;
  });

  const hero = page.getByRole("region", { name: "Today’s menu" });
  const todayOriginal = hero.getByRole("button", { name: `View Breakfast: ${source.name}` });
  const todayUpdated = hero.getByRole("button", { name: `View Breakfast: ${destination.name}` });

  await page.goto("/");
  await expect(page.getByText(english)).toBeVisible();
  await chooseLanguage(page, "Español");
  await expect(page.getByText(spanish)).toBeVisible();
  await page
    .getByRole("region", { name: "Esta semana" })
    .getByRole("link", { name: "Menús guardados", exact: true })
    .click();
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
  await checked.check();
  await egg.click();
  await expect(weekdays).toContainText("Wednesday");
  await ingredientUsage.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("link", { name: "Back to menus", exact: true }).click();

  const homeReads = api.reads["/menus/home"];
  const detailReads = api.reads["/menus/1"];
  await handle(page, source, "Wednesday", "Breakfast").click();
  await expect(handle(page, source, "Wednesday", "Breakfast")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await handle(page, destination, "Monday", "Afternoon tea").click();
  await expect
    .poll(() => api.mealSwaps)
    .toEqual([
      { id: menu.id, language: "en", body: { assignments: swapEntries(source, destination) } },
    ]);
  await expect(dayCard(page, "Monday").getByText("Saving meal swap…")).toBeVisible();
  await expect(todayOriginal).toBeVisible();
  await expect(todayUpdated).toHaveCount(0);
  await expect(recipeButton(page, "Monday", destination, "Afternoon tea")).toBeVisible();

  await page
    .getByRole("region", { name: "This week" })
    .getByRole("link", { name: "Saved Menus", exact: true })
    .click();
  await expect(dayCard(page, "Monday").getByText("Saving meal swap…")).toBeVisible();
  await expect(handle(page, source, "Wednesday", "Breakfast")).toBeDisabled();
  await expect(handle(page, destination, "Monday", "Afternoon tea")).toBeDisabled();
  await handle(page, source, "Wednesday", "Breakfast").click({ force: true });
  await handle(page, destination, "Monday", "Afternoon tea").click({ force: true });
  await recipeButton(page, "Monday", destination, "Afternoon tea").click();
  const preview = page.getByRole("dialog", { name: destination.name });
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(recipeButton(page, "Wednesday", source, "Breakfast")).toBeVisible();
  expect(api.mealSwaps).toHaveLength(1);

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
  expect(api.mealSwaps).toHaveLength(1);
  expect(api.reads["/menus/home"]).toBe(homeReads);
  expect(api.reads["/menus/1"]).toBe(detailReads);
});

test.describe("tap selection", () => {
  test.use({ hasTouch: true });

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
    api.mealSwapBarrier = new Promise<void>((resolve) => {
      confirmSwap = resolve;
    });
    api.readBarriers["/menus/1"] = new Promise<void>((resolve) => {
      finishRead = resolve;
    });

    await page.goto("/");
    const sourceHandle = handle(page, source, "Monday", "Breakfast");
    await expect(sourceHandle).toBeVisible();
    const handleBox = await sourceHandle.boundingBox();
    const recipeBox = await recipeButton(page, "Monday", source, "Breakfast").boundingBox();
    expect(handleBox).toMatchObject({ width: 44, height: 44 });
    expect(handleBox!.x + handleBox!.width).toBeLessThanOrEqual(recipeBox!.x);
    await sourceHandle.tap();
    await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
    await handle(page, destination, "Tuesday", "Breakfast").tap();
    await expect.poll(() => api.mealSwaps).toHaveLength(1);
    await page
      .getByRole("region", { name: "This week" })
      .getByRole("link", { name: "Saved Menus", exact: true })
      .click();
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
  const destinationHandle = handle(page, destination, "Tuesday", "Breakfast");

  await page.goto("/saved-menus");
  await page.getByRole("button", { name: /Oct 12.*Oct 18/ }).click();
  await sourceHandle.focus();
  await page.keyboard.press("Enter");
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "true");
  await expect(dayCard(page, "Monday").getByText(/selected\. Choose a meal/)).toBeVisible();
  await destinationHandle.focus();
  await page.keyboard.press("Escape");
  await expect(sourceHandle).toBeFocused();
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
  await expect(dayCard(page, "Monday").getByText("Swap canceled.")).toBeVisible();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(sourceHandle).toHaveAttribute("aria-pressed", "false");
  expect(api.mealSwaps).toHaveLength(0);

  await page.keyboard.press("Space");
  await destinationHandle.focus();
  await page.keyboard.press("Space");
  await expect(dayCard(page, "Tuesday").getByText("Meals swapped.")).toBeVisible();
  await expect(recipeButton(page, "Tuesday", source, "Breakfast")).toBeFocused();
  await expect(recipeButton(page, "Monday", destination, "Breakfast")).toBeVisible();
  expect(api.mealSwaps).toEqual([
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
    await expect(dayCard(page, "Wednesday").getByText("Meals swapped.")).toBeVisible();
    expect(api.mealSwaps.map(({ body }) => body.assignments)).toEqual([expected]);
  });
}
