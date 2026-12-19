import { editorScreen, expect, test } from "./fixtures/app";
import { menu, today } from "./fixtures/data";

test("plans from an empty list, opens the next week, and confirms regeneration", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  await page.goto("/saved-menus");
  await expect(page.getByRole("heading", { name: "No saved menus yet" })).toBeVisible();
  await expect(page.getByText("Once you plan a week, it will appear here.")).toBeVisible();
  await page.getByRole("button", { name: "Plan next week" }).click();
  const view = page.getByRole("button", { name: "View next week’s menu" });
  await expect(view).toBeVisible();
  await expect(page.getByRole("region", { name: /Dec 14/ })).toBeVisible();
  expect(api.calls("POST", "/menus").map((request) => request.body)).toEqual([
    { week_start: "2026-12-14" },
  ]);
  const nextWeek = api.menus[0];

  api.menus.push(menu());
  await page.reload();
  const savedWeeks = page.getByRole("navigation", { name: "Saved weeks" });
  await savedWeeks.getByRole("button", { name: /Current/ }).click();
  await expect(page.getByRole("heading", { level: 3, name: /Dec 7/ })).toBeVisible();
  await view.click();
  const heading = page.getByRole("heading", { level: 3, name: /Dec 14/ });
  await expect(heading).toBeFocused();
  const selected = page.getByRole("region", { name: /Dec 14/ });
  const meals = selected.getByRole("button", { name: /^View (Breakfast|Lunch|Dinner):/ });
  await expect(meals).toHaveCount(nextWeek.days.flatMap(({ slots }) => slots).length);
  const firstPlan = await meals.allTextContents();

  const regenerate = page.getByRole("button", { name: "Regenerate menu" });
  const confirmation = page.getByRole("dialog", { name: "Replace next week’s menu?" });
  const regeneratePath = `/menus/${nextWeek.id}/regenerate`;
  await regenerate.click();
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(regenerate).toBeFocused();
  expect(api.calls("POST", regeneratePath)).toEqual([]);
  await regenerate.click();
  await confirmation.getByRole("button", { name: "Replace menu" }).click();
  await expect.poll(() => meals.allTextContents()).not.toEqual(firstPlan);
  expect(api.calls("POST", regeneratePath).map(({ body }) => body)).toEqual([{ date: today }]);
});

test("explains the empty saved-menu list in Spanish", async ({ page, api }) => {
  api.menus.length = 0;
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.goto("/saved-menus");
  await expect(page.getByRole("heading", { name: "Aún no hay menús guardados" })).toBeVisible();
  await expect(page.getByText("Cuando planees una semana, aparecerá aquí.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Planear próxima semana" })).toBeEnabled();
});

test("keeps the displayed week and its edit mode when planning next week", async ({ page }) => {
  await page.goto("/saved-menus");
  const currentWeek = page.getByRole("region", { name: /Dec 7/ });
  await currentWeek.getByRole("button", { name: "Edit menu", exact: true }).click();
  const editLunch = currentWeek.getByRole("button", { name: "Edit Wednesday lunch" });
  await expect(editLunch).toBeEnabled();

  await page.getByRole("button", { name: "Plan next week" }).click();
  await expect(page.getByRole("button", { name: "View next week’s menu" })).toBeVisible();
  await expect(currentWeek).toBeVisible();
  await expect(editLunch).toBeEnabled();
  await expect(currentWeek.getByRole("button", { name: "Edit menu", pressed: true })).toBeVisible();
});

test("keeps the planning card during a same-week date change and refresh failure", async ({
  page,
  api,
}) => {
  await page.goto("/saved-menus");
  const card = page.getByRole("region", { name: "Next week" });
  const plan = card.getByRole("button", { name: "Plan next week" });
  await expect(plan).toBeEnabled();
  const failure = api.override("GET", "/home", "abort");
  const refresh = api.hold("GET", "/home");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  try {
    await refresh.reached;
    await expect(card).toBeVisible();
    await expect(plan).toBeDisabled();
  } finally {
    refresh.release();
  }
  const notice = page.getByText(
    "We couldn’t refresh next week’s plan. Your last loaded plan is still here.",
  );
  await expect(notice).toBeVisible();
  await expect(card).toBeVisible();
  await expect(plan).toBeDisabled();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(plan).toBeEnabled();
  await expect(notice).toHaveCount(0);
});

test("disables slot edits during regeneration and clears the old save message", async ({
  page,
  api,
}) => {
  const [nextWeek] = api.menus;
  nextWeek.week_start = "2026-12-14";
  nextWeek.week_end = "2026-12-20";
  for (const [index, day] of nextWeek.days.entries()) day.date = `2026-12-${14 + index}`;
  await page.goto("/saved-menus");
  const week = page.getByRole("region", { name: /Dec 14/ });
  const editLunch = week.getByRole("button", { name: "Edit Wednesday lunch" });
  await week.getByRole("button", { name: "Edit menu", exact: true }).click();
  await editLunch.click();
  const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
  await picker.getByRole("radio", { name: "Lentil soup" }).click();
  await picker.getByRole("button", { name: "Replace meal", exact: true }).click();
  await expect(picker).toHaveCount(0);
  const saved = week
    .getByRole("status")
    .filter({ hasText: "Wednesday lunch updated to Lentil soup." });
  await expect(saved).toHaveCount(1);

  const regenerate = api.hold("POST", `/menus/${nextWeek.id}/regenerate`);
  await page.getByRole("button", { name: "Regenerate menu" }).click();
  await page
    .getByRole("dialog", { name: "Replace next week’s menu?" })
    .getByRole("button", { name: "Replace menu" })
    .click();
  try {
    await regenerate.reached;
    await expect(editLunch).toBeDisabled();
  } finally {
    regenerate.release();
  }
  await expect(editLunch).toBeEnabled();
  await expect(saved).toHaveCount(0);
  await expect(week.getByRole("button", { name: "Edit menu", pressed: true })).toBeVisible();
});

test("offers a first recipe when Saved Menus has no recipes or menus", async ({ page, api }) => {
  api.menus.length = 0;
  api.meals.length = 0;
  await page.goto("/saved-menus");
  const create = page.getByRole("button", { name: "Add your first recipe" });
  await expect(create).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan next week" })).toHaveCount(0);
  await create.click();
  await expect(editorScreen(page)).toBeVisible();
});

test("saved weeks stay usable while next-week planning loads, fails, and retries", async ({
  page,
  api,
}) => {
  const failure = api.override("GET", "/home", "abort");
  const request = api.hold("GET", "/home");
  await page.goto("/saved-menus");
  try {
    await request.reached;
    await expect(page.getByText("Loading next week’s plan…")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Saved weeks" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit menu" })).toBeEnabled();
  } finally {
    request.release();
  }
  const error = page.getByText("We couldn’t load next week’s plan. Please try again.");
  await expect(error).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit menu" })).toBeEnabled();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("button", { name: "Plan next week" })).toBeEnabled();
});

test("returns from the shopping list to Home or the selected saved week", async ({ page }) => {
  await page.goto("/");
  const shoppingList = page.getByRole("link", { name: "Shopping list" });
  const back = page.getByRole("link", { name: "Back to menus" });
  await shoppingList.click();
  await back.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  await page.goto("/saved-menus");
  await page.getByRole("button", { name: "Plan next week" }).click();
  const view = page.getByRole("button", { name: "View next week’s menu" });
  await expect(view).toBeVisible();
  await page
    .getByRole("navigation", { name: "Saved weeks" })
    .getByRole("button", { name: /Current/ })
    .click();
  await shoppingList.click();
  await back.click();
  await expect(page).toHaveURL("/saved-menus");
  await expect(page.getByRole("heading", { level: 3, name: /Dec 7/ })).toBeVisible();
});

test(
  "keeps the planning card off the phone's week picker",
  { tag: "@responsive" },
  async ({ page }) => {
    test.skip(page.viewportSize()!.width >= 760, "The separate week picker is a phone layout.");
    await page.goto("/saved-menus");
    const plan = page.getByRole("button", { name: "Plan next week" });
    await expect(plan).toBeVisible();
    await page.getByRole("button", { name: "Change week" }).click();
    await expect(page.getByRole("navigation", { name: "Saved weeks" })).toBeVisible();
    await expect(plan).toBeHidden();
    await page.getByRole("button", { name: "Back to menu" }).click();
    await expect(plan).toBeVisible();
  },
);
