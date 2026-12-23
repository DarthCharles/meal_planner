import type { Page } from "@playwright/test";
import { addWeeks, formatISO, parseISO } from "date-fns";

import {
  cancelEditor,
  editorScreen,
  expect,
  navigateTo,
  saveNewRecipe,
  test,
} from "./fixtures/app";
import { mealNamed, menuForWeek, menuId, today } from "./fixtures/data";

const currentStart = "2026-12-07";
const nextStart = "2026-12-14";
const nextCard = (page: Page) => page.getByRole("region", { name: "Next week", exact: true });
const planNext = (page: Page) => nextCard(page).getByRole("button", { name: "Plan next week" });
const openNext = (page: Page) => nextCard(page).getByRole("link", { name: "Open", exact: true });
const thisCard = (page: Page) => page.getByRole("region", { name: "This week", exact: true });
const planThis = (page: Page) => thisCard(page).getByRole("button", { name: "Plan this week" });
const weekTitles = (page: Page) => page.getByRole("heading", { level: 3 });
const currentWeek = (page: Page) => page.getByRole("link", { name: /^This week.*Current$/ });
const pastWeeks = (page: Page) => page.getByRole("region", { name: "Past weeks" });
const weekPage = (page: Page) => page.getByRole("region", { name: "Week menu" });
const backToSaved = (page: Page) => page.getByRole("link", { name: "Back to Saved Menus" });
const more = (page: Page) => weekPage(page).getByRole("button", { name: "More week actions" });
const regenerate = (page: Page) => page.getByRole("menuitem", { name: "Regenerate menu" });
const editMenu = (page: Page) =>
  weekPage(page).getByRole("button", { name: "Edit menu", exact: true });
const done = (page: Page) => weekPage(page).getByRole("button", { name: "Done", exact: true });
const ribbon = (page: Page) => weekPage(page).getByRole("navigation", { name: "Day of the week" });

async function openRegeneration(page: Page) {
  await more(page).click();
  await regenerate(page).click();
}
const confirmation = (page: Page) => page.getByRole("dialog", { name: "Replace this menu?" });
const replaceMenu = (page: Page) =>
  confirmation(page).getByRole("button", { name: "Replace menu" });

test("plans this week in place on a weekday, then offers next week and updates Home", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  await page.goto("/saved-menus");
  await expect(page.getByText("0 weeks", { exact: true })).toBeVisible();
  await expect(weekTitles(page)).toHaveText(["This week"]);
  await expect(thisCard(page).getByText("Not planned yet.", { exact: false })).toBeVisible();
  await expect(pastWeeks(page)).toHaveCount(0);
  const pending = api.hold("POST", "/menus");
  await expect(planThis(page)).toBeEnabled();
  await planThis(page).press("Enter");
  // Holding the refresh leaves only the cache that planning updated.
  let refresh: ReturnType<typeof api.hold>;
  try {
    await pending.reached;
    await expect(thisCard(page).getByRole("button", { name: "Planning…" })).toBeDisabled();
    await expect(page).toHaveURL("/saved-menus");
    refresh = api.hold("GET", "/home");
  } finally {
    pending.release();
  }
  try {
    await expect(currentWeek(page)).toBeFocused();
    await expect(weekTitles(page)).toHaveText(["Next week", "This week"]);
    await expect(page.getByText("1 week", { exact: true })).toBeVisible();
    await navigateTo(page, "My menu");
    await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  } finally {
    refresh.release();
  }
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
    { week_start: currentStart },
  ]);
});

test("plans next week in place, then offers both links for it", async ({ page, api }) => {
  await page.goto("/saved-menus");
  const pending = api.hold("POST", "/menus");
  await expect(planNext(page)).toBeEnabled();
  await planNext(page).press("Enter");
  try {
    await pending.reached;
    await expect(nextCard(page).getByRole("button", { name: "Planning…" })).toBeDisabled();
  } finally {
    pending.release();
  }
  await expect(openNext(page)).toBeFocused();
  await expect(nextCard(page).getByRole("status")).toHaveText("Planned");
  const plannedActions = nextCard(page).getByRole("link");
  await expect(plannedActions).toHaveCount(2);
  await expect(plannedActions.nth(0)).toHaveAccessibleName("Shopping list");
  await expect(plannedActions.nth(1)).toHaveAccessibleName("Open");
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([{ week_start: nextStart }]);

  await openNext(page).click();
  await expect(page).toHaveURL(`/menus/${api.menus[1].id}`);
  const heading = weekPage(page).getByRole("heading", { level: 2, name: /Dec 14/ });
  await expect(heading).toBeFocused();
  await expect(weekPage(page).getByText("Upcoming", { exact: true })).toBeVisible();
});

for (const { day, date } of [
  { day: "Wednesday", date: "2026-12-09" },
  { day: "Saturday", date: "2026-12-12" },
  { day: "Sunday", date: "2026-12-13" },
]) {
  test(`keeps a planned next week below an unplanned week on ${day}`, async ({ page, api }) => {
    const next = menuForWeek(nextStart, 100);
    api.menus.splice(0, api.menus.length, next);
    await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
    await page.goto("/saved-menus");
    await expect(weekTitles(page)).toHaveText(["This week", "Next week"]);
    await expect(planThis(page)).toBeEnabled();
    await expect(
      nextCard(page).getByRole("link", { name: /^Next week.*Planned$/ }),
    ).toHaveAttribute("href", `/menus/${next.id}`);
    await expect(page.getByRole("region", { name: "Upcoming weeks" })).toHaveCount(0);
  });
}

for (const { day, date } of [
  { day: "Saturday", date: "2026-12-12" },
  { day: "Sunday", date: "2026-12-13" },
]) {
  test(`leads with next week on ${day} and plans this week from its row`, async ({ page, api }) => {
    api.menus.length = 0;
    await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
    await page.goto("/saved-menus");
    await expect(weekTitles(page)).toHaveText(["Next week", "This week"]);
    await expect(planNext(page)).toBeEnabled();
    await expect(planThis(page)).toHaveText("Plan");
    await planThis(page).press("Enter");
    await expect(currentWeek(page)).toBeFocused();
    await expect(weekTitles(page)).toHaveText(["Next week", "This week"]);
    await expect(planNext(page)).toBeEnabled();
    expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
      { week_start: currentStart },
    ]);
  });
}

test("moves next week below this week when it is planned first on a weekend", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00"));
  await page.goto("/saved-menus");
  await planNext(page).press("Enter");
  await expect(nextCard(page).getByRole("link", { name: /^Next week/ })).toBeFocused();
  await expect(weekTitles(page)).toHaveText(["This week", "Next week"]);
  await expect(planThis(page)).toBeEnabled();
});

test("leaves focus where it moved while this week was being planned", async ({ page, api }) => {
  api.menus.length = 0;
  await page.clock.setFixedTime(new Date("2026-12-13T12:00:00"));
  await page.goto("/saved-menus");
  const pending = api.hold("POST", "/menus");
  await planThis(page).press("Enter");
  try {
    await pending.reached;
    await planNext(page).focus();
  } finally {
    pending.release();
  }
  await expect(currentWeek(page)).toBeVisible();
  await expect(planNext(page)).toBeFocused();
});

test(
  "shows a failed plan on the weekend row in Spanish",
  { tag: "@responsive" },
  async ({ page, api }) => {
    api.menus.length = 0;
    api.override("POST", "/menus", {
      status: 422,
      body: {
        error: { code: "insufficient_meals", details: { meal_types: ["breakfast"], available: 0 } },
      },
    });
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.clock.setFixedTime(new Date("2026-12-12T12:00:00"));
    await page.goto("/saved-menus");
    const row = page.getByRole("region", { name: "Esta semana", exact: true });
    const plan = row.getByRole("button", { name: "Planear esta semana" });
    await plan.click();
    const link = row.getByRole("link", { name: "Ir a Mis comidas" });
    await expect(link).toBeVisible();
    await expect(row.getByRole("status").filter({ hasText: /desayuno/i })).toBeVisible();
    await expect(plan).toBeEnabled();
    const { width } = page.viewportSize()!;
    const button = (await plan.boundingBox())!;
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  },
);

test("offers a first recipe for this week when the Spanish list has no recipes or menus", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  api.meals.length = 0;
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.goto("/saved-menus");
  await expect(page.getByRole("heading", { name: "Menús guardados" })).toBeVisible();
  await expect(page.getByText("0 semanas", { exact: true })).toBeVisible();
  await expect(weekTitles(page)).toHaveText(["Esta semana"]);
  const card = page.getByRole("region", { name: "Esta semana", exact: true });
  await expect(card.getByText("Agrega una que ya sepas cocinar.", { exact: true })).toBeVisible();
  const create = card.getByRole("button", { name: "Agregar receta", exact: true });
  await expect(page.getByRole("button", { name: "Planear esta semana" })).toHaveCount(0);
  await create.press("Enter");
  await expect(editorScreen(page)).toBeVisible();
  await cancelEditor(page);
  await expect(page).toHaveURL("/saved-menus");
  await expect(create).toBeFocused();
});

test("offers only next week for a first recipe on a weekend", async ({ page, api }) => {
  api.menus.length = 0;
  api.meals.length = 0;
  await page.clock.setFixedTime(new Date("2026-12-13T12:00:00"));
  await page.goto("/saved-menus");
  await expect(weekTitles(page)).toHaveText(["Next week"]);
  await expect(nextCard(page).getByRole("button", { name: "Add recipe" })).toBeVisible();
});

test("opens My meals after the first recipe saved from a week card", async ({ page, api }) => {
  api.menus.length = 0;
  api.meals.length = 0;
  await page.goto("/saved-menus");
  await thisCard(page).getByRole("button", { name: "Add recipe", exact: true }).click();
  await saveNewRecipe(page, "Chilaquiles");
  await expect(page).toHaveURL("/meals");
  await expect(page.getByRole("link", { name: "Chilaquiles", exact: true })).toBeVisible();
});

test("explains insufficient recipes inside the card and links to Meals", async ({ page, api }) => {
  api.override("POST", "/menus", {
    status: 422,
    body: {
      error: { code: "insufficient_meals", details: { meal_types: ["breakfast"], available: 0 } },
    },
  });
  await page.goto("/saved-menus");
  await planNext(page).click();
  const notice = nextCard(page)
    .getByRole("status")
    .filter({ hasText: /Add a recipe for breakfast/i });
  await expect(notice).toBeVisible();
  await currentWeek(page).click();
  await backToSaved(page).click();
  await expect(notice).toBeVisible();
  await expect(planNext(page)).toBeEnabled();
  await nextCard(page).getByRole("link", { name: "Go to My Meals" }).click();
  await expect(page).toHaveURL("/meals");
});

test("opens the concurrently planned menu after menu_exists without an error", async ({
  page,
  api,
}) => {
  await page.goto("/saved-menus");
  await expect(planNext(page)).toBeEnabled();
  const pending = api.hold("POST", "/menus");
  await planNext(page).click();
  const next = menuForWeek(nextStart, 100);
  try {
    await pending.reached;
    await currentWeek(page).focus();
    api.menus.push(next);
  } finally {
    pending.release();
  }
  await expect(openNext(page)).toHaveAttribute("href", `/menus/${next.id}`);
  await expect(nextCard(page).getByRole("status")).toHaveText("Planned");
  await expect(currentWeek(page)).toBeFocused();
  await expect(page.getByText("2 weeks", { exact: true })).toBeVisible();
  expect(api.calls("GET", "/home").length).toBeGreaterThanOrEqual(2);
});

test("keeps editing available on the current week while planning next week", async ({
  page,
  api,
}) => {
  const pending = api.hold("POST", "/menus");
  await page.goto("/saved-menus");
  await planNext(page).click();
  const editLunch = weekPage(page).getByRole("button", { name: /^Change Wednesday lunch: / });
  try {
    await pending.reached;
    await currentWeek(page).click();
    await weekPage(page).getByRole("button", { name: "Edit menu", exact: true }).click();
    await expect(editLunch).toBeEnabled();
  } finally {
    pending.release();
  }
  await expect(editLunch).toBeEnabled();
  await expect(done(page)).toBeVisible();
  await done(page).click();
  await backToSaved(page).click();
  await expect(openNext(page)).toBeVisible();
});

test("keeps the planning card during a same-week date change and refresh failure", async ({
  page,
  api,
}) => {
  await page.goto("/saved-menus");
  await expect(planNext(page)).toBeEnabled();
  const failure = api.override("GET", "/home", "abort");
  const refresh = api.hold("GET", "/home");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  try {
    await refresh.reached;
    await expect(nextCard(page)).toBeVisible();
    await expect(planNext(page)).toBeDisabled();
  } finally {
    refresh.release();
  }
  const notice = page.getByText(
    "We couldn’t refresh your week’s plan. Your last loaded plan is still here.",
  );
  await expect(notice).toBeVisible();
  await expect(planNext(page)).toBeDisabled();
  await expect(currentWeek(page)).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(planNext(page)).toBeEnabled();
  await expect(notice).toHaveCount(0);
});

test("keeps the cached archive visible through a failed refresh", async ({ page, api }) => {
  const past = menuForWeek("2026-11-30", 100);
  api.menus.push(past);
  await page.goto("/saved-menus");
  const pastLink = pastWeeks(page).getByRole("link");
  await expect(pastLink).toHaveAttribute("href", `/menus/${past.id}`);
  await navigateTo(page, "My meals");
  const failure = api.override("GET", "/menus", "abort");
  await page.clock.setFixedTime(new Date("2026-12-09T12:01:00"));
  await navigateTo(page, "Saved Menus");

  const notice = page.getByText(
    "We couldn’t refresh saved menus. Your last loaded weeks are still here.",
  );
  await expect(notice).toBeVisible();
  await expect(pastLink).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(pastLink).toBeVisible();
});

for (const scenario of [
  {
    path: "/home",
    loading: "Loading your week’s plan…",
    failed: "We couldn’t load your week’s plan. Please try again.",
    usable: currentWeek,
  },
  {
    path: "/menus",
    loading: "Loading saved menus…",
    failed: "We couldn’t load saved menus. Please try again.",
    usable: planNext,
  },
]) {
  test(`keeps the other part of the list usable when ${scenario.path} loads or fails`, async ({
    page,
    api,
  }) => {
    const next = menuForWeek(nextStart, 100);
    if (scenario.path === "/home") api.menus.push(next);
    const failure = api.override("GET", scenario.path, "abort");
    const request = api.hold("GET", scenario.path);
    await page.goto("/saved-menus");
    try {
      await request.reached;
      await expect(page.getByRole("status").filter({ hasText: scenario.loading })).toBeAttached();
      await expect(scenario.usable(page)).toBeEnabled();
    } finally {
      request.release();
    }
    const notice = page.getByText(scenario.failed);
    await expect(notice).toBeVisible();
    await expect(scenario.usable(page)).toBeEnabled();
    const upcoming = page.getByRole("region", { name: "Upcoming weeks", exact: true });
    if (scenario.path === "/home") {
      await expect(upcoming.getByRole("link")).toHaveAttribute("href", `/menus/${next.id}`);
    }
    failure.stop();
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    if (scenario.path === "/home") {
      await expect(openNext(page)).toHaveAttribute("href", `/menus/${next.id}`);
      await expect(upcoming).toHaveCount(0);
    } else {
      await expect(planNext(page)).toBeEnabled();
      await expect(page.getByText("1 week", { exact: true })).toBeVisible();
    }
    await expect(notice).toHaveCount(0);
  });
}

test("groups 150 past weeks and renders one link per saved week", async ({ page, api }) => {
  const next = menuForWeek(nextStart, 200);
  const later = menuForWeek("2026-12-28", 201);
  const history = Array.from({ length: 150 }, (_, index) => {
    const date = addWeeks(parseISO("2026-11-30"), -index);
    return menuForWeek(formatISO(date, { representation: "date" }), index + 1);
  });
  api.menus.push(next, later, ...history);
  await page.goto("/saved-menus");
  await expect(page.getByText("153 weeks", { exact: true })).toBeVisible();
  const past = pastWeeks(page);
  await expect(past.getByRole("button", { name: "November 2026 5 weeks" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(past.getByRole("link").first()).toHaveAttribute("href", `/menus/${history[0].id}`);
  await expect(past.getByRole("button", { name: /^October 2026/ })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  const year = past.getByRole("button", { name: "2025 52 weeks" });
  await expect(year).toHaveAttribute("aria-expanded", "false");
  await year.press("Enter");
  await expect(past.getByRole("button", { name: /^December 2025/ })).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  await expect(page.getByRole("region", { name: "Later weeks" }).getByRole("link")).toHaveAttribute(
    "href",
    `/menus/${later.id}`,
  );
  const buttons = past.getByRole("button", { expanded: false, name: /^20\d{2} / });
  while (await buttons.count()) await buttons.first().click();
  const months = past.getByRole("button", { expanded: false });
  while (await months.count()) await months.first().click();
  const links = page.getByRole("region", { name: "Saved menus", exact: true }).getByRole("link");
  const menuLinks = (
    await links.evaluateAll((items) => items.map((link) => link.getAttribute("href")))
  ).filter((href) => /^\/menus\/[^/]+$/.test(href ?? ""));
  expect(menuLinks.sort()).toEqual(api.menus.map(({ id }) => `/menus/${id}`).sort());
});

test("opens the newest month and its previous-year fold with Spanish headings", async ({
  page,
  api,
}) => {
  api.menus.splice(0, api.menus.length, menuForWeek("2025-12-29", 101));
  await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
  await page.goto("/saved-menus");
  for (const name of ["2025 1 semana", "Diciembre de 2025 1 semana"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  }
  await expect(
    page.getByRole("region", { name: "Semanas anteriores" }).getByRole("link"),
  ).toHaveCount(1);
});

test("restores folds and scroll via both Back controls, and starts at the top from the menu", async ({
  page,
  api,
}) => {
  api.menus.push(
    ...Array.from({ length: 52 }, (_, index) => {
      const date = addWeeks(parseISO("2025-12-29"), -index);
      return menuForWeek(formatISO(date, { representation: "date" }), index + 1);
    }),
  );
  const homeFailure = api.override("GET", "/home", "abort");
  await page.goto("/saved-menus");
  const archive = pastWeeks(page);
  const november = archive.getByRole("button", { name: /^November 2025/ });
  await november.click();
  const october = archive.getByRole("button", { name: /^October 2025/ });
  await october.click();
  const august = archive.getByRole("button", { name: /^August 2025/ });
  await august.click();
  const augustWeek = archive.getByRole("link", { name: /^Aug 4/ });
  const scroll = () => page.evaluate(() => window.scrollY);
  homeFailure.stop();
  const request = api.hold("GET", "/home");
  await page.getByRole("button", { name: "Try again" }).click();
  let savedScroll: number;
  try {
    await request.reached;
    await augustWeek.scrollIntoViewIfNeeded();
    await expect.poll(scroll).toBeGreaterThan(0);
    savedScroll = await scroll();
  } finally {
    request.release();
  }
  await expect(planNext(page)).toBeEnabled();
  await expect.poll(scroll).toBe(savedScroll);

  await augustWeek.click();
  await expect(weekPage(page).getByRole("heading", { level: 2, name: /Aug 4/ })).toBeFocused();
  await expect.poll(scroll).toBe(0);
  await backToSaved(page).click();
  await expect(august).toHaveAttribute("aria-expanded", "true");
  await expect.poll(scroll).toBe(savedScroll);
  await augustWeek.click();
  await expect(weekPage(page).getByRole("heading", { level: 2, name: /Aug 4/ })).toBeFocused();
  await page.goBack();
  await expect(august).toHaveAttribute("aria-expanded", "true");
  await expect.poll(scroll).toBe(savedScroll);

  await page.goBack();
  await expect(weekPage(page)).toBeVisible();
  await page.goForward();
  await expect(august).toHaveAttribute("aria-expanded", "true");
  await expect.poll(scroll).toBe(savedScroll);

  await navigateTo(page, "My meals");
  await navigateTo(page, "Saved Menus");
  await expect.poll(scroll).toBe(0);
  await expect(august).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(august).toHaveAttribute("aria-expanded", "false");
});

test("cancels regeneration, then confirms it and updates Home and the shopping preview", async ({
  page,
  api,
}) => {
  const todayMeals = page.getByRole("region", { name: "Today", exact: true });
  const shoppingLink = page.getByRole("link", { name: "Shopping list", exact: true });
  const pasta = page
    .getByRole("region", { name: "Shopping receipt" })
    .getByRole("button", { name: "Pasta", exact: true });
  await page.goto("/");
  await expect(todayMeals.getByText("Tuna salad", { exact: true })).toBeVisible();
  await shoppingLink.click();
  await expect(page.getByRole("region", { name: "Shopping receipt" })).toBeVisible();
  await expect(pasta).toHaveCount(0);
  await navigateTo(page, "Saved Menus");
  await currentWeek(page).click();
  const path = `/menus/${menuId}/regenerate`;
  await openRegeneration(page);
  await confirmation(page).getByRole("button", { name: "Cancel" }).click();
  await expect(more(page)).toBeFocused();
  expect(api.calls("POST", path)).toEqual([]);

  const meals = weekPage(page).getByRole("button", { name: /^View (Breakfast|Lunch|Dinner):/ });
  const firstPlan = await meals.allTextContents();
  await openRegeneration(page);
  await replaceMenu(page).click();
  await expect.poll(() => meals.allTextContents()).not.toEqual(firstPlan);
  expect(api.calls("POST", path).map(({ body }) => body)).toEqual([{ date: today }]);

  await navigateTo(page, "My menu");
  await expect(todayMeals.getByText("Lentil soup", { exact: true })).toBeVisible();
  await shoppingLink.click();
  await expect(pasta).toBeVisible();
});

test("keeps editing locked while a menu regenerates", async ({ page, api }) => {
  const next = menuForWeek(nextStart, 100);
  api.menus.push(next);
  await page.goto(`/menus/${next.id}`);
  const request = api.hold("POST", `/menus/${next.id}/regenerate`);
  await openRegeneration(page);
  await replaceMenu(page).click();
  try {
    await request.reached;
    await expect(editMenu(page)).toBeDisabled();
    await expect(weekPage(page).getByRole("status")).toHaveText("Regenerating…");
    await more(page).click();
    await expect(regenerate(page)).toBeDisabled();
    await page.keyboard.press("Escape");
  } finally {
    request.release();
  }
  await expect(editMenu(page)).toBeEnabled();
  await editMenu(page).click();
  await expect(
    weekPage(page).getByRole("button", { name: /^Change Wednesday lunch: / }),
  ).toBeEnabled();
});

test("hides regeneration on past weeks and handles menu_in_past from the API", async ({
  page,
  api,
}) => {
  const past = menuForWeek("2026-11-30", 100);
  api.menus.push(past);
  await page.goto("/saved-menus");
  await pastWeeks(page).getByRole("link").click();
  await expect(weekPage(page).getByText("Past", { exact: true })).toBeVisible();
  await expect(more(page)).toHaveCount(0);
  await backToSaved(page).click();
  await currentWeek(page).click();

  api.override("POST", `/menus/${menuId}/regenerate`, {
    status: 409,
    body: { error: { code: "menu_in_past" } },
  });
  await openRegeneration(page);
  await replaceMenu(page).click();
  const notice = weekPage(page).getByText(
    "This week has already ended, so its menu can’t be replanned.",
  );
  await expect(notice).toBeVisible();
  await more(page).click();
  await expect(regenerate(page)).toBeDisabled();
  await page.keyboard.press("Escape");
  await backToSaved(page).click();
  await currentWeek(page).click();
  await expect(notice).toBeVisible();
  await more(page).click();
  await expect(regenerate(page)).toBeDisabled();
});

test("offers a way back when the menu is removed during regeneration", async ({ page, api }) => {
  const request = api.hold("POST", `/menus/${menuId}/regenerate`);
  await page.goto("/saved-menus");
  await currentWeek(page).click();
  await openRegeneration(page);
  await replaceMenu(page).click();
  try {
    await request.reached;
    api.menus.length = 0;
  } finally {
    request.release();
  }
  await expect(weekPage(page).getByText("This menu no longer exists.")).toBeVisible();
  await expect(more(page)).toHaveCount(0);
  await backToSaved(page).click();
  await expect(page).toHaveURL("/saved-menus");
  await expect(currentWeek(page)).toHaveCount(0);
});

test("shows week loading and retry, with a way back when the menu is missing", async ({
  page,
  api,
}) => {
  const path = `/menus/${menuId}`;
  const failure = api.override("GET", path, "abort");
  const request = api.hold("GET", path);
  await page.goto(path);
  try {
    await request.reached;
    await expect(
      weekPage(page).getByRole("status").filter({ hasText: "Finding your menu…" }),
    ).toBeAttached();
  } finally {
    request.release();
  }
  await expect(
    weekPage(page).getByText("We couldn’t load your menu. Please try again."),
  ).toBeVisible();
  failure.stop();
  api.menus.length = 0;
  await weekPage(page).getByRole("button", { name: "Try again" }).click();
  await expect(weekPage(page).getByText("This menu no longer exists.")).toBeVisible();
  await backToSaved(page).click();
  await expect(page).toHaveURL("/saved-menus");
});

test(
  "shows planning and the current week above the fold",
  { tag: "@responsive" },
  async ({ page, api }) => {
    api.menus.push(menuForWeek("2026-11-30", 100));
    await page.goto("/saved-menus");
    await expect(planNext(page)).toBeEnabled();
    await expect(pastWeeks(page)).toBeVisible();
    const bounds = await Promise.all([
      nextCard(page).boundingBox(),
      page.getByRole("region", { name: "This week", exact: true }).boundingBox(),
      pastWeeks(page).boundingBox(),
    ]);
    const [next, current, past] = bounds;
    const { width, height } = page.viewportSize()!;
    expect(next).not.toBeNull();
    expect(current).not.toBeNull();
    expect(past).not.toBeNull();
    expect(next!.y + next!.height).toBeLessThanOrEqual(height);
    expect(current!.y + current!.height).toBeLessThanOrEqual(height);
    expect(current!.y).toBeGreaterThanOrEqual(next!.y + next!.height);
    expect(current!.x).toBeCloseTo(next!.x, 0);
    expect((await currentWeek(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await planNext(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(
      (await pastWeeks(page)
        .getByRole("button", { name: /^November 2026/ })
        .boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    if (width >= 901) {
      expect(past!.x).toBeGreaterThanOrEqual(next!.x + next!.width);
      expect(past!.y).toBeCloseTo(next!.y, 0);
    } else {
      expect(past!.x).toBeCloseTo(next!.x, 0);
      expect(past!.y).toBeGreaterThanOrEqual(current!.y + current!.height);
    }
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(documentWidth).toBeLessThanOrEqual(width);

    api.menus.pop();
    const archive = api.hold("GET", "/menus");
    await page.reload();
    let loadingPlanButton;
    try {
      await archive.reached;
      await expect(planNext(page)).toBeEnabled();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      loadingPlanButton = await planNext(page).boundingBox();
    } finally {
      archive.release();
    }

    await expect(page.getByText("1 week", { exact: true })).toBeVisible();
    await expect(pastWeeks(page)).toHaveCount(0);
    await expect(planNext(page)).toBeEnabled();
    const loadedPlanButton = await planNext(page).boundingBox();
    if (!loadingPlanButton || !loadedPlanButton) {
      throw new Error("Plan next week must have a bounding box before and after the archive loads");
    }
    for (const dimension of ["x", "y", "width", "height"] as const) {
      expect(
        Math.abs(loadedPlanButton[dimension] - loadingPlanButton[dimension]),
      ).toBeLessThanOrEqual(2);
    }
    expect((await nextCard(page).boundingBox())!.width).toBeCloseTo(next!.width, 0);
  },
);

test("opens the current week at today, tracks scrolling and jumps, and opens recipes at rest", async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  api.menus[0].days[5].slots = [];
  const detail = api.hold("GET", `/menus/${menuId}`);
  await page.goto(`/menus/${menuId}`);
  try {
    await detail.reached;
    await expect(weekPage(page).getByRole("status")).toHaveText("Finding your menu…");
    await expect(weekPage(page).getByText("Nothing planned for this day.")).toBeVisible();
  } finally {
    detail.release();
  }

  const todayDay = weekPage(page).getByRole("article", { name: /Wednesday December 9/ });
  const sunday = ribbon(page).getByRole("button", { name: "Sunday, December 13" });
  const saturday = ribbon(page).getByRole("button", { name: "Saturday, December 12" });
  await expect(weekPage(page).getByRole("heading", { level: 2, name: /Dec 7/ })).toBeFocused();
  await expect
    .poll(async () => {
      const strip = (await ribbon(page).boundingBox())!;
      const card = (await todayDay.boundingBox())!;
      const gap = card.y - strip.y - strip.height;
      return gap >= 0 && gap <= 32;
    })
    .toBe(true);
  const before = await page.evaluate(() => window.scrollY);
  await todayDay.getByRole("button", { name: "View Lunch: Tuna salad" }).click();
  const recipe = page.getByRole("dialog", { name: "Tuna salad" });
  await expect(recipe).toBeVisible();
  await recipe.getByRole("button", { name: "Close" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);

  const tuesdayDay = weekPage(page).getByRole("article", { name: /Tuesday December 8/ });
  const tuesdayBox = (await tuesdayDay.boundingBox())!;
  const stripBox = (await ribbon(page).boundingBox())!;
  await page.mouse.wheel(0, tuesdayBox.y - stripBox.y - stripBox.height);
  await expect(ribbon(page).getByRole("button", { name: "Tuesday, December 8" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  const tuesday = ribbon(page).getByRole("button", { name: "Tuesday, December 8" });
  await tuesday.click();
  const titleClearOfRibbon = async () => {
    const strip = (await ribbon(page).boundingBox())!;
    const title = (await tuesdayDay.getByRole("heading").boundingBox())!;
    return title.y >= strip.y + strip.height;
  };
  await editMenu(page).click();
  await expect(done(page)).toBeFocused();
  await expect.poll(titleClearOfRibbon).toBe(true);
  await done(page).click();
  await expect(editMenu(page)).toBeFocused();
  await expect.poll(titleClearOfRibbon).toBe(true);

  await saturday.click();
  await expect(saturday).toHaveAttribute("aria-current", "true");
  await expect(weekPage(page).getByText("Nothing planned for this day.")).toBeVisible();
  await sunday.click();
  await expect(sunday).toHaveAttribute("aria-current", "true");

  await editMenu(page).click();
  await expect(done(page)).toBeFocused();
  const editDinner = weekPage(page).getByRole("button", { name: /^Change Sunday dinner: / });
  await editDinner.click();
  const picker = page.getByRole("dialog", { name: "Edit Sunday dinner" });
  await expect(picker).toBeVisible();
  await picker.getByRole("button", { name: "Close" }).click();
  await expect(editDinner).toBeFocused();
  await done(page).click();
  await expect(editMenu(page)).toBeFocused();
});

test("undoes a replacement and a swap, replacing the previous toast and clearing it on Done", async ({
  page,
  api,
}) => {
  const original = mealNamed("Pasta");
  const replacement = mealNamed("Lentil soup");
  const tuna = mealNamed("Tuna salad");
  const target = api.menus[0].days[2].slots.find(({ meal_type }) => meal_type === "lunch")!;
  const partner = api.menus[0].days[1].slots.find(({ meal_type }) => meal_type === "lunch")!;
  target.meal = original;
  await page.goto(`/menus/${menuId}`);
  await editMenu(page).click();
  const editLunch = weekPage(page).getByRole("button", { name: /^Change Wednesday lunch: / });
  const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
  const undo = page.getByRole("button", { name: "Undo", exact: true });

  await editLunch.click();
  await picker.getByRole("button", { name: "Use Lentil soup", exact: true }).click();
  await expect(
    page.getByText("Replaced Wednesday lunch with Lentil soup", { exact: true }),
  ).toBeVisible();
  const pendingUndo = api.hold("PATCH", `/menus/${menuId}/slots/${target.id}`);
  await undo.click();
  try {
    await pendingUndo.reached;
    await expect(page.getByRole("button", { name: "Undoing…" })).toBeDisabled();
    await expect(done(page)).toBeDisabled();
    await expect(editLunch).toBeDisabled();
  } finally {
    pendingUndo.release();
  }
  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await expect(editLunch).toContainText("Pasta");
  expect(api.calls("PATCH", `/menus/${menuId}/slots/${target.id}`).map(({ body }) => body)).toEqual(
    [
      { expected_meal_id: original.id, meal_id: replacement.id },
      { expected_meal_id: replacement.id, meal_id: original.id },
    ],
  );

  await editLunch.click();
  await picker
    .getByRole("button", { name: "Swap with Tuna salad from Tuesday lunch", exact: true })
    .click();
  await expect(
    page.getByText("Swapped Wednesday lunch with Tuna salad", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Undone", { exact: true })).toHaveCount(0);
  await undo.click();
  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await expect(editLunch).toContainText("Pasta");
  expect(api.calls("POST", `/menus/${menuId}/swaps`).map(({ body }) => body)).toEqual([
    {
      a: { slot_id: target.id, expected_meal_id: original.id },
      b: { slot_id: partner.id, expected_meal_id: tuna.id },
    },
    {
      a: { slot_id: target.id, expected_meal_id: tuna.id },
      b: { slot_id: partner.id, expected_meal_id: original.id },
    },
  ]);
  await editLunch.click();
  await picker.getByRole("button", { name: "Use Lentil soup", exact: true }).click();
  const firstChange = page.getByText("Replaced Wednesday lunch with Lentil soup", { exact: true });
  await expect(firstChange).toBeVisible();
  await expect(undo).toBeVisible();

  const editThursday = weekPage(page).getByRole("button", { name: /^Change Thursday lunch: / });
  await editThursday.click();
  const thursdayPicker = page.getByRole("dialog", { name: "Edit Thursday lunch" });
  await thursdayPicker.getByRole("button", { name: "Use Pasta", exact: true }).click();
  const secondChange = page.getByText("Replaced Thursday lunch with Pasta", { exact: true });
  await expect(secondChange).toBeVisible();
  await expect(firstChange).toHaveCount(0);
  await expect(undo).toHaveCount(0);
  await done(page).click();
  await expect(secondChange).toHaveCount(0);
  await expect(editMenu(page)).toBeFocused();
});

test("shows a refresh error in the editing bar and keeps Undo distinct from refreshing", async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const lunch = api.menus[0].days[2].slots.find(({ meal_type }) => meal_type === "lunch")!;
  lunch.meal = mealNamed("Pasta");
  const path = `/menus/${menuId}`;
  await page.goto(path);
  await editMenu(page).click();
  await weekPage(page)
    .getByRole("button", { name: /^Change Wednesday lunch: / })
    .click();
  const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
  await picker.getByRole("button", { name: "Use Lentil soup", exact: true }).click();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeEnabled();

  const failure = api.override("GET", path, "abort");
  const request = api.hold("GET", path);
  await page.clock.setFixedTime(new Date("2026-12-09T12:01:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  try {
    await request.reached;
    await expect(undo).toBeDisabled();
    await expect(page.getByRole("button", { name: "Undoing…" })).toHaveCount(0);
  } finally {
    request.release();
  }
  const bar = page.locator('[data-slot="action-bar"]');
  await expect(
    bar.getByText("We couldn’t refresh your menu. Your last loaded plan is still here.", {
      exact: true,
    }),
  ).toBeInViewport();
  const retry = bar.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toBeInViewport();
  await expect(undo).toBeDisabled();
  failure.stop();
  await retry.click();

  await expect(undo).toBeEnabled();
  await undo.press("Escape");
  await expect(undo).toHaveCount(0);
  await expect(done(page)).toBeVisible();
});

for (const scenario of [
  "stale_slot",
  "archived",
  "menu_not_found",
  "slot_not_found",
  "meal_already_scheduled",
] as const) {
  test(`handles ${scenario} while undoing a replacement`, async ({ page, api }) => {
    const target = api.menus[0].days[2].slots.find(({ meal_type }) => meal_type === "lunch")!;
    const original = mealNamed("Pasta");
    target.meal = original;
    await page.goto(`/menus/${menuId}`);
    await editMenu(page).click();
    const editLunch = weekPage(page).getByRole("button", { name: /^Change Wednesday lunch: / });
    await editLunch.click();
    const picker = page.getByRole("dialog", { name: "Edit Wednesday lunch" });
    await picker.getByRole("button", { name: "Use Lentil soup", exact: true }).click();
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await expect(undo).toBeVisible();

    switch (scenario) {
      case "stale_slot":
        target.meal = mealNamed("Tuna salad");
        break;
      case "meal_already_scheduled":
        api.menus[0].days[1].slots.find(({ meal_type }) => meal_type === "lunch")!.meal = original;
        break;
      case "archived":
        api.meals.find(({ id }) => id === original.id)!.archived_at = "2026-12-09T12:00:00Z";
        break;
      case "menu_not_found":
        api.menus.length = 0;
        break;
      case "slot_not_found":
        api.menus[0].days[2].slots = api.menus[0].days[2].slots.filter(
          ({ id }) => id !== target.id,
        );
        break;
    }

    await undo.click();
    const toast = page.getByRole("region", { name: /^Menu changes/ });
    if (scenario === "stale_slot") {
      await expect(
        toast.getByText("The slot changed. The edit was not undone.", { exact: true }),
      ).toBeVisible();
      await expect(editLunch).toContainText("Tuna salad");
    } else if (scenario === "meal_already_scheduled") {
      await expect(
        toast.getByText(
          "This change can’t be undone. The previous recipe is already scheduled elsewhere in the week.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(editLunch).toContainText("Lentil soup");
    } else if (scenario === "archived") {
      await expect(
        toast.getByText(
          "This change can’t be undone. The previous meals can no longer be used in the menu.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(editLunch).toContainText("Lentil soup");
    } else {
      const vanished =
        scenario === "menu_not_found"
          ? "This menu no longer exists."
          : "This meal slot no longer exists.";
      await expect(weekPage(page).getByText(vanished, { exact: true })).toBeVisible();
      await expect(done(page)).toHaveCount(0);
      await expect(backToSaved(page)).toBeVisible();
      if (scenario === "slot_not_found") await expect(editMenu(page)).toBeFocused();
    }
    await expect(undo).toHaveCount(0);
  });
}

test(
  "fits the Spanish action row, keeps the last day clear, and compacts wide weeks",
  {
    tag: "@responsive",
  },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/menus/${menuId}`);
    const actions = page.getByRole("group", { name: "Acciones de la semana", exact: true });
    const edit = actions.getByRole("button", { name: "Editar menú", exact: true });
    const shopping = actions.getByRole("link", { name: "Lista de compras", exact: true });
    const overflow = actions.getByRole("button", { name: "Más acciones de la semana" });
    const days = page.getByRole("article");
    const dateStrip = page.getByRole("navigation", { name: "Día de la semana" });
    await expect(edit).toBeEnabled();
    await expect(days).toHaveCount(7);

    const { width, height } = page.viewportSize()!;
    const controls = [overflow, shopping, edit];
    const boxes = await Promise.all(controls.map((control) => control.boundingBox()));
    const middle = boxes[0]!.y + boxes[0]!.height / 2;
    boxes.forEach((box) => {
      expect(box!.y + box!.height / 2).toBeCloseTo(middle, 0);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    });
    expect(boxes[0]!.x + boxes[0]!.width).toBeLessThan(boxes[1]!.x);
    expect(boxes[1]!.x + boxes[1]!.width).toBeLessThan(boxes[2]!.x);
    expect(boxes[1]!.width).toBeCloseTo(boxes[2]!.width, 0);
    await overflow.focus();
    for (const control of controls.slice(1)) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
    }
    for (const control of controls) {
      const contentFits = await control.evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const contents = document.createRange();
        contents.selectNodeContents(node);
        const rects = [...contents.getClientRects()];
        return (
          rects.length > 0 &&
          rects.every(({ left, right }) => left >= bounds.left - 1 && right <= bounds.right + 1)
        );
      });
      expect(contentFits).toBe(true);
    }

    if (width >= 901) {
      await expect(dateStrip).toHaveCount(0);
      const first = (await days.first().boundingBox())!;
      const last = (await days.last().boundingBox())!;
      expect(first.y).toBeGreaterThan(middle);
      expect(last.y + last.height).toBeLessThanOrEqual(height);
    } else {
      if (width === 320) {
        await expect(shopping.getByText("Compras", { exact: true })).toBeVisible();
        await expect(shopping.getByText("Lista de compras", { exact: true })).toBeHidden();
      }
      const lastDay = dateStrip.getByRole("button", { name: /domingo.*13 de diciembre/i });
      await lastDay.click();
      await expect(lastDay).toHaveAttribute("aria-current", "true");
      const bar = page.locator('[data-slot="action-bar"]');
      await expect
        .poll(async () => {
          const day = (await days.last().boundingBox())!;
          const dock = (await bar.boundingBox())!;
          return day.y + day.height <= dock.y;
        })
        .toBe(true);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect
        .poll(async () => {
          const dock = (await bar.boundingBox())!;
          return dock.y + dock.height;
        })
        .toBeCloseTo(height, 0);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  },
);
