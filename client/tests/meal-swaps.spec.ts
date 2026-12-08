import type { Locator, Page } from "@playwright/test";

import type { MealSwapAssignments, Menu, ScheduledMeal } from "../src/types";
import { expect, navigateTo, test } from "./fixtures/app";
import { copyScheduledDay, meals } from "./fixtures/data";

function dayCard(page: Page, day: string) {
  return page.getByRole("article").filter({
    has: page.getByRole("heading", { name: day, exact: true }),
  });
}

function editMenu(page: Page) {
  return page.getByRole("button", { name: "Edit menu", exact: true });
}

async function openPicker(page: Page, title = "Edit Monday breakfast") {
  const opener = page.getByRole("button", { name: title, exact: true });
  await opener.click();
  const picker = page.getByRole("dialog", { name: title, exact: true });
  await expect(picker.getByRole("heading", { name: title, exact: true })).toBeFocused();
  return { opener, picker };
}

function swapOption(picker: Locator, meal: ScheduledMeal, day: string) {
  return picker.getByRole("radio", { name: `${meal.name} On the menu · ${day}`, exact: true });
}

function swapButton(picker: Locator) {
  return picker.getByRole("button", { name: "Swap meals", exact: true });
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

function breakfastPair(menu: Menu) {
  const [monday, tuesday] = menu.days;
  const source = monday.meals[0];
  const destination = { ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" };
  monday.meals = [source];
  tuesday.meals = [destination];
  menu.days = [monday, tuesday];
  return { source, destination };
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
  const { opener, picker } = await openPicker(page, "Edit Wednesday breakfast");
  const option = swapOption(picker, destination, "Monday");
  await option.click();
  expect(api.mealAssignmentSaves).toHaveLength(0);
  await expect(
    picker.getByText(
      `${destination.name} is already on the menu for Monday Afternoon tea. Swap it with ${source.name} from Wednesday breakfast?`,
    ),
  ).toBeVisible();
  const confirm = swapButton(picker);
  try {
    await confirm.click();
    await expect
      .poll(() => api.mealAssignmentSaves)
      .toEqual([
        { id: menu.id, language: "en", body: { assignments: swapEntries(source, destination) } },
      ]);
    await expect(picker.getByText("Saving meal swap…", { exact: true })).toBeVisible();
    await expect(confirm).toBeDisabled();
    await expect(picker.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(picker).toBeVisible();
    expect(api.menus[0].days[2].meals[0].id).toBe(source.id);
  } finally {
    confirmSwap();
  }

  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Meals swapped." })).toHaveText(
    "Meals swapped.",
  );
  await expect(todayUpdated).toBeVisible();
  await navigateTo(page, "Saved Menus");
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
    const { picker } = await openPicker(page);
    await expect(swapOption(picker, candidate, candidateDay)).toHaveCount(0);
    await swapOption(picker, valid, "Wednesday").click();
    await swapButton(picker).click();
    await expect(picker).toHaveCount(0);
    expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([expected]);
  });
}

test("chooses the exact occurrence in an older week and restores focus after cancel and save", async ({
  page,
  api,
}) => {
  const archive = {
    ...structuredClone(api.menus[0]),
    id: 2,
    from: "2026-10-12T00:00:00Z",
    to: "2026-10-18T23:59:59Z",
  };
  const [monday, tuesday, wednesday] = archive.days;
  monday.meals = [monday.meals[0]];
  tuesday.meals = [{ ...tuesday.meals[2], meal_type_id: 1, meal_type: "breakfast" }];
  wednesday.meals = [{ ...wednesday.meals[2], meal_type_id: 1, meal_type: "breakfast" }];
  archive.days = archive.days.map((day) => copyScheduledDay(day, archive.id));
  api.menus.push(archive);
  const [source] = archive.days[0].meals;
  const [destination] = archive.days[2].meals;

  await page.goto("/saved-menus");
  await page
    .getByRole("navigation", { name: "Saved weeks" })
    .getByRole("button", { name: /Oct 12/ })
    .click();
  await editMenu(page).click();
  const { opener, picker } = await openPicker(page);
  await expect(swapOption(picker, destination, "Tuesday")).toBeVisible();
  const wednesdayOption = swapOption(picker, destination, "Wednesday");
  await wednesdayOption.press("Space");
  await expect(wednesdayOption).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(api.mealAssignmentSaves).toHaveLength(0);
  expect(api.unusedMealReplacements).toHaveLength(0);

  await opener.press("Enter");
  await wednesdayOption.press("Space");
  await swapButton(picker).press("Enter");
  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(recipeButton(page, "Monday", destination, "Breakfast")).toBeVisible();
  await expect(recipeButton(page, "Tuesday", destination, "Breakfast")).toBeVisible();
  await expect(recipeButton(page, "Wednesday", source, "Breakfast")).toBeVisible();
  expect(api.mealAssignmentSaves).toEqual([
    { id: archive.id, language: "en", body: { assignments: swapEntries(source, destination) } },
  ]);
});

test("refreshes a stale partner and requires a fresh selection", async ({ page, api }) => {
  const [menu] = api.menus;
  const { source, destination } = breakfastPair(menu);
  const updated = { ...destination, ...meals[1], meal_types: ["breakfast"] };

  await page.goto("/");
  await editMenu(page).click();
  const { picker } = await openPicker(page);
  await swapOption(picker, destination, "Tuesday").click();
  const initialReads = api.reads["/menus/home"];
  api.mealAssignmentError = { status: 409, code: "stale_assignment" };
  menu.days[1].meals[0] = updated;

  await swapButton(picker).click();
  await expect(picker.getByText("The schedule changed. Choose a recipe again.")).toBeVisible();
  await expect(swapOption(picker, destination, "Tuesday")).toHaveCount(0);
  const updatedOption = swapOption(picker, updated, "Tuesday");
  await expect(updatedOption).not.toBeChecked();
  await expect(picker.getByRole("button", { name: "Replace meal", exact: true })).toBeDisabled();
  expect(api.reads["/menus/home"]).toBeGreaterThan(initialReads);
  expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([
    swapEntries(source, destination),
  ]);

  delete api.mealAssignmentError;
  await updatedOption.click();
  await swapButton(picker).click();
  await expect(picker).toHaveCount(0);
  expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([
    swapEntries(source, destination),
    swapEntries(source, updated),
  ]);
});

test("allows a swap when unused recipes fail to load", async ({ page, api }) => {
  const [menu] = api.menus;
  const { source, destination } = breakfastPair(menu);
  const candidates = `/menus/${menu.id}/meal_assignments/${source.assignment_id}/replacement_candidates`;
  api.readErrors[candidates] = "Candidates unavailable";

  await page.goto("/");
  await editMenu(page).click();
  const { picker } = await openPicker(page);
  await expect(picker.getByText("Could not check which recipes are unused.")).toBeVisible();
  await swapOption(picker, destination, "Tuesday").click();
  await swapButton(picker).click();
  await expect(picker).toHaveCount(0);
  expect(api.mealAssignmentSaves.map(({ body }) => body.assignments)).toEqual([
    swapEntries(source, destination),
  ]);
});

test("keeps the missing-menu notice when Saved Menus selects a fallback week", async ({
  page,
  api,
}) => {
  const [menu] = api.menus;
  const { destination } = breakfastPair(menu);
  const older = { ...menu, id: 2, from: "2026-10-12", to: "2026-10-18" };
  older.days = menu.days.map((day) => copyScheduledDay(day, older.id));
  api.menus.push(older);
  await page.goto("/saved-menus");
  await editMenu(page).click();
  const { picker } = await openPicker(page);
  await swapOption(picker, destination, "Tuesday").click();
  api.mealAssignmentError = { status: 404, code: "menu_not_found" };
  api.menus = [older];

  await swapButton(picker).click();
  await expect(
    picker.getByText("This menu is no longer available.", { exact: false }),
  ).toBeVisible();
  await picker.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("button", { name: /Oct 12.*Oct 18/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.getByText("The menu you were editing is no longer available.")).toBeVisible();
  expect(api.mealAssignmentSaves).toHaveLength(1);
});

test("clears an unconfirmed swap when a menu refresh changes the selected slot", async ({
  page,
  api,
}) => {
  const [menu] = api.menus;
  const { source, destination } = breakfastPair(menu);

  await page.goto("/");
  await editMenu(page).click();
  const { picker } = await openPicker(page);
  await swapOption(picker, destination, "Tuesday").click();
  await expect(swapButton(picker)).toBeEnabled();

  const updated = { ...destination, ...meals[1], meal_types: ["breakfast"] };
  menu.days[1].meals[0] = updated;
  await page.evaluate(() => {
    localStorage.setItem("comal.locale", "es");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "comal.locale", storageArea: localStorage }),
    );
  });

  const spanishPicker = page.getByRole("dialog", { name: "Editar desayuno del lunes" });
  const updatedOption = spanishPicker.getByRole("radio", {
    name: `${updated.name} En el menú · martes`,
    exact: true,
  });
  await expect(updatedOption).toBeVisible();
  await expect(updatedOption).not.toBeChecked();
  await expect(
    spanishPicker.getByText("El menú cambió. Vuelve a elegir una receta."),
  ).toBeVisible();
  await expect(
    spanishPicker.getByRole("button", { name: "Reemplazar comida", exact: true }),
  ).toBeDisabled();
  expect(api.mealAssignmentSaves).toHaveLength(0);

  await updatedOption.click();
  await expect(
    spanishPicker.getByText(
      `${updated.name} ya está en el menú para desayuno del martes. ¿Intercambiar por ${source.name} de desayuno del lunes?`,
    ),
  ).toBeVisible();
  await spanishPicker.getByRole("button", { name: "Intercambiar comidas", exact: true }).click();
  await expect(spanishPicker).toHaveCount(0);
  expect(api.mealAssignmentSaves).toEqual([
    { id: menu.id, language: "es", body: { assignments: swapEntries(source, updated) } },
  ]);
});
