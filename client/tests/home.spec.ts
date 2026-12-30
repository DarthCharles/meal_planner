import type { Page } from "@playwright/test";

import {
  cancelEditor,
  editorScreen,
  expect,
  navigateTo,
  saveNewRecipe,
  test,
} from "./fixtures/app";
import { menu, today } from "./fixtures/data";

for (const locale of ["en", "es"] as const) {
  const spanish = locale === "es";
  const labels = {
    week: spanish ? "Esta semana" : "This week",
    ribbon: spanish ? "Día de la semana" : "Day of the week",
    today: spanish ? "Hoy" : "Today",
    wednesdayDate: spanish ? "miércoles, 9 de diciembre" : "Wednesday, December 9",
    mondayDate: spanish ? "lunes, 7 de diciembre" : "Monday, December 7",
    sundayDate: spanish ? "domingo, 13 de diciembre" : "Sunday, December 13",
    thursdayDate: spanish ? "10 de diciembre" : "December 10",
    thursday: spanish ? "jueves" : "Thursday",
    past: spanish ? /^Días pasados,/ : /^Past days,/,
    pastRange: spanish ? "Días pasados, lun 7 – mar 8" : "Past days, Mon 7 – Tue 8",
    onePastDay: spanish ? "Días pasados, lun 7" : "Past days, Mon 7",
    later: spanish ? "Más adelante esta semana" : "Later this week",
    shopping: spanish ? "Lista de compras" : "Shopping list",
    emptyDay: spanish ? "No hay comidas planeadas para este día." : "Nothing planned for this day.",
    noMenu: spanish ? "Esta semana aún no tiene menú" : "This week has no menu yet",
    planHelp: spanish
      ? "Comal elige cada comida de tus recetas."
      : "Comal fills every meal from your recipes.",
    savedMenus: spanish ? "Ver menús guardados" : "Browse saved menus",
    plan: spanish ? "Planear esta semana" : "Plan this week",
    welcome: spanish
      ? "Tu semana de comidas, sin pensarla"
      : "A week of meals, already figured out",
    writeRecipe: spanish ? "Escribir una receta mía" : "Write my own recipe",
    loading: spanish ? "Buscando tu menú…" : "Finding your menu…",
    loadError: spanish
      ? "No pudimos cargar tu menú. Inténtalo de nuevo."
      : "We couldn’t load your menu. Please try again.",
    retry: spanish ? "Intentar de nuevo" : "Try again",
  };

  test.describe(`Home in ${locale}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((language) => {
        localStorage.setItem("comal.locale", language);
      }, locale);
    });

    test("shows this week's plan and selects another day from the keyboard", async ({
      page,
      api,
    }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 2, name: labels.week })).toBeVisible();
      const selected = page.getByRole("region", { name: labels.today, exact: true });
      await expect(selected.getByText("Oatmeal", { exact: true })).toBeVisible();
      await expect(selected.getByText(labels.wednesdayDate, { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 3 })).toHaveText([
        labels.today,
        labels.later,
        labels.past,
      ]);
      await expect(page.getByRole("region", { name: labels.later })).toBeVisible();
      await expect(
        page.getByRole("button", { name: labels.pastRange, exact: true }),
      ).toHaveAttribute("aria-expanded", "false");

      const ribbon = page.getByRole("radiogroup", { name: labels.ribbon });
      await expect(ribbon.getByRole("radio")).toHaveCount(7);
      const todayCell = ribbon.getByRole("radio", { checked: true });
      await expect(todayCell).toHaveAttribute("aria-current", "date");
      await todayCell.press("ArrowRight", { delay: 50 });
      const thursday = page.getByRole("region", { name: labels.thursday, exact: true });
      await expect(thursday.getByText(labels.thursdayDate, { exact: true })).toBeVisible();
      await expect(ribbon.getByRole("radio", { checked: true })).toHaveAccessibleName(
        new RegExp(labels.thursday, "i"),
      );
      expect(api.calls("GET", "/home")[0].query.get("date")).toBe(today);
    });

    test("shows one date in the fold on Tuesday", async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-08T12:00:00Z"));
      await page.goto("/");
      await expect(
        page.getByRole("button", { name: labels.onePastDay, exact: true }),
      ).toBeVisible();
    });

    test("Monday has no past days and shows a message for a day with no slots", async ({
      page,
      api,
    }) => {
      await page.clock.setFixedTime(new Date("2026-12-07T12:00:00"));
      api.menus[0].days[0].slots = [];
      await page.goto("/");
      const selected = page.getByRole("region", { name: labels.today, exact: true });
      await expect(selected.getByText(labels.mondayDate, { exact: true })).toBeVisible();
      await expect(selected.getByText(labels.emptyDay)).toBeVisible();
      await expect(selected.getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("button", { name: labels.past })).toHaveCount(0);
      await expect(page.getByRole("region", { name: labels.later })).toBeVisible();
    });

    test("Sunday puts six days in the fold and hides the later days", async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-13T12:00:00"));
      await page.goto("/");
      const selected = page.getByRole("region", { name: labels.today, exact: true });
      await expect(selected.getByText(labels.sundayDate, { exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: labels.later })).toHaveCount(0);
      await page.getByRole("button", { name: labels.past }).click();
      await expect(page.getByRole("heading", { level: 4 })).toHaveCount(6);
    });

    test("offers planning and saved menus for a week without a menu", async ({ page, api }) => {
      api.menus.length = 0;
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 3, name: labels.noMenu })).toBeVisible();
      await expect(page.getByRole("radiogroup", { name: labels.ribbon })).toHaveCount(0);
      await expect(page.getByRole("link", { name: labels.shopping })).toHaveCount(0);
      await expect(page.getByText(labels.planHelp, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: labels.plan })).toBeEnabled();
      const days = page.getByRole("list", { name: labels.week }).getByRole("listitem");
      await expect(days).toHaveCount(7);
      await expect(days.and(page.locator('[aria-current="date"]'))).toContainText(
        labels.wednesdayDate,
      );
      await page.getByRole("link", { name: labels.savedMenus }).click();
      await expect(page).toHaveURL("/saved-menus");
      await expect(page.getByRole("button", { name: labels.plan })).toBeVisible();
    });

    test("starts onboarding when the household has no recipes or menus", async ({ page, api }) => {
      api.menus.length = 0;
      api.meals.length = 0;
      await page.goto("/");
      const invitation = page.getByRole("heading", { level: 2, name: labels.welcome });
      await expect(invitation).toBeVisible();
      await expect(page.getByRole("heading", { name: labels.week })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: labels.noMenu })).toHaveCount(0);
      await expect(page.getByRole("link", { name: labels.savedMenus })).toHaveCount(0);

      const create = page.getByRole("button", { name: labels.writeRecipe, exact: true });
      await create.press("Enter");
      await expect(editorScreen(page)).toBeVisible();
      await cancelEditor(page);
      await expect(page).toHaveURL("/");
      await expect(create).toBeFocused();
    });

    test("keeps onboarding out of loading and a failed read", async ({ page, api }) => {
      api.menus.length = 0;
      api.meals.length = 0;
      const failure = api.override("GET", "/home", "abort");
      const request = api.hold("GET", "/home");
      const invitation = page.getByRole("heading", { name: labels.welcome });
      await page.goto("/");
      try {
        await request.reached;
        await expect(page.getByRole("status").filter({ hasText: labels.loading })).toBeAttached();
        await expect(invitation).toHaveCount(0);
      } finally {
        request.release();
      }
      await expect(page.getByText(labels.loadError)).toBeVisible();
      await expect(invitation).toHaveCount(0);
      failure.stop();
      await page.getByRole("button", { name: labels.retry, exact: true }).click();
      await expect(invitation).toBeVisible();
    });

    test("shows loading and retries a failed first read", async ({ page, api }) => {
      const failure = api.override("GET", "/home", "abort");
      const request = api.hold("GET", "/home");
      await page.goto("/");
      try {
        await request.reached;
        await expect(page.getByRole("status").filter({ hasText: labels.loading })).toBeAttached();
        await expect(page.getByRole("radiogroup", { name: labels.ribbon })).toHaveCount(0);
      } finally {
        request.release();
      }
      await expect(page.getByText(labels.loadError)).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: labels.week })).toBeVisible();
      await expect(page.getByRole("heading", { level: 3 })).toHaveCount(0);
      failure.stop();
      await page.getByRole("button", { name: labels.retry, exact: true }).click();
      await expect(page.getByRole("region", { name: labels.today, exact: true })).toBeVisible();
    });
  });
}

const planWeek = (page: Page) => page.getByRole("button", { name: "Plan this week" });
const todayRegion = (page: Page) => page.getByRole("region", { name: "Today", exact: true });
const weekHeading = (page: Page) =>
  page.getByRole("heading", { level: 2, name: "This week", exact: true });

test("plans the week in place and keeps keyboard focus", async ({ page, api }) => {
  api.menus.length = 0;
  await page.goto("/");
  const pending = api.hold("POST", "/menus");
  await planWeek(page).press("Enter");
  try {
    await pending.reached;
    await expect(page.getByRole("button", { name: "Planning…" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Browse saved menus" })).toBeEnabled();
  } finally {
    pending.release();
  }
  await expect(todayRegion(page)).toBeVisible();
  await expect(weekHeading(page)).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Planned" })).toBeAttached();
  await expect(page).toHaveURL("/");
  expect(api.calls("POST", "/menus").map(({ body }) => body)).toEqual([
    { week_start: "2026-12-07" },
  ]);
});

test("explains insufficient recipes until the next visit", async ({ page, api }) => {
  api.menus.length = 0;
  api.override("POST", "/menus", {
    status: 422,
    body: {
      error: { code: "insufficient_meals", details: { meal_types: ["breakfast"], available: 0 } },
    },
  });
  await page.goto("/");
  await planWeek(page).press("Enter");
  const shortage = page.getByRole("heading", { name: "You need more recipes to plan this week" });
  await expect(shortage).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: /Add a recipe for breakfast/i }),
  ).toBeAttached();
  await expect(planWeek(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse saved menus" })).toBeVisible();
  const goToMeals = page.getByRole("link", { name: "Go to My Meals" });
  await expect(goToMeals).toBeFocused();
  const failure = api.override("GET", "/home", "abort");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await expect(shortage).toBeVisible();
  await expect(goToMeals).toBeFocused();
  failure.stop();
  await goToMeals.press("Enter");
  await expect(page).toHaveURL("/meals");
  await navigateTo(page, "My menu");
  await expect(planWeek(page)).toBeEnabled();
  await expect(shortage).toHaveCount(0);
});

test("shows the week someone else planned first, without an error", async ({ page, api }) => {
  api.menus.length = 0;
  await page.goto("/");
  const pending = api.hold("POST", "/menus");
  await planWeek(page).press("Enter");
  try {
    await pending.reached;
    api.menus.push(menu());
  } finally {
    pending.release();
  }
  await expect(todayRegion(page)).toBeVisible();
  await expect(weekHeading(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(planWeek(page)).toHaveCount(0);
});

test("retries a failed plan, and does not offer one on outdated data", async ({ page, api }) => {
  api.menus.length = 0;
  api.override("POST", "/menus", "abort", 1);
  await page.goto("/");
  await planWeek(page).press("Enter");
  const notice = page.getByText("Could not connect. Please try again.");
  await expect(notice).toBeVisible();
  await expect(planWeek(page)).toBeFocused();

  const failure = api.override("GET", "/home", "abort");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await expect(planWeek(page)).toHaveCount(0);
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();

  await planWeek(page).click();
  await expect(todayRegion(page)).toBeVisible();
  await expect(notice).toHaveCount(0);
  expect(api.calls("POST", "/menus")).toHaveLength(2);
});

test("keeps the past-days fold open across navigation and resets it on reload", async ({
  page,
}) => {
  await page.goto("/");
  const fold = page.getByRole("button", { name: /^Past days,/ });
  await fold.press("Enter");
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("heading", { name: "Monday, December 7" })).toBeVisible();
  await navigateTo(page, "My meals");
  await navigateTo(page, "My menu");
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(fold).toHaveAttribute("aria-expanded", "false");
});

test("returns to today after the menu or local date changes", async ({ page, api }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: /Monday/ }).click();
  await expect(page.getByRole("region", { name: "Monday", exact: true })).toBeVisible();

  api.menus[0].id = "0193a1f2-0000-7000-8000-000000002021";
  await page.clock.setFixedTime(new Date("2026-12-09T12:01:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: /Monday/ }).click();
  await expect(page.getByRole("region", { name: "Monday", exact: true })).toBeVisible();

  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page
      .getByRole("region", { name: "Today", exact: true })
      .getByText("Thursday, December 10", { exact: true }),
  ).toBeVisible();
  expect(api.calls("GET", "/home").at(-1)?.query.get("date")).toBe("2026-12-10");
});

test("keeps the cached plan visible through a failed refresh", async ({ page, api }) => {
  await page.goto("/");
  const selected = page.getByRole("region", { name: "Today", exact: true });
  await expect(selected).toBeVisible();
  await navigateTo(page, "My meals");

  const failure = api.override("GET", "/home", "abort");
  await page.clock.setFixedTime(new Date("2026-12-09T12:01:00"));
  await navigateTo(page, "My menu");
  const refreshNotice = page.getByText(
    "We couldn’t refresh your menu. Your last loaded plan is still here.",
  );
  await expect(refreshNotice).toBeVisible();
  await expect(selected.getByText("Oatmeal", { exact: true })).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(refreshNotice).toHaveCount(0);
  await expect(selected).toBeVisible();
});

test("opens the cookbook when only past menus remain and keeps the current menu while it exists", async ({
  page,
  api,
}) => {
  for (const meal of api.meals) meal.archived_at = "2026-12-13T12:00:00Z";
  await page.goto("/");
  const cookbook = page.getByRole("heading", { name: "Cookbook", exact: true });
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  await expect(cookbook).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await page.reload();
  await expect(page).toHaveURL("/cookbook");
  await expect(cookbook).toBeVisible();
  await expect(page.getByText("How many people eat at home?")).toHaveCount(0);
});

test("opens My meals after saving the first recipe, without returning to the editor", async ({
  page,
  api,
}) => {
  api.menus.length = 0;
  api.meals.length = 0;
  await page.goto("/");
  await page.getByRole("button", { name: "Write my own recipe", exact: true }).click();
  await saveNewRecipe(page, "Chilaquiles");
  await expect(page).toHaveURL("/meals");
  await expect(page.getByRole("link", { name: "Chilaquiles", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Meals", exact: true })).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(editorScreen(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This week has no menu yet" })).toBeVisible();
});

for (const leave of ["Done", "Back", "Cancel", "browser Back"]) {
  test(`leaves the first recipe's warnings for My meals with ${leave}`, async ({ page, api }) => {
    api.menus.length = 0;
    api.meals.length = 0;
    api.mealWarnings = [{ code: "no_ingredients" }];
    await page.goto("/");
    await page.getByRole("button", { name: "Write my own recipe", exact: true }).click();
    await saveNewRecipe(page, "Chilaquiles");
    const warnings = page.getByRole("region", { name: "Recipe saved. A few things to check:" });
    await expect(warnings).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Edit meal" })).toBeFocused();

    if (leave === "browser Back") await page.goBack();
    else if (leave === "Done") await warnings.getByRole("button", { name: leave }).click();
    else await editorScreen(page).getByRole("button", { name: leave, exact: true }).first().click();
    await expect(page).toHaveURL("/meals");
    await expect(editorScreen(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Chilaquiles", exact: true })).toBeVisible();
  });
}

test("keeps the current week during a same-week date change and loads a new week", async ({
  page,
  api,
}) => {
  await page.goto("/");
  const ribbon = page.getByRole("radiogroup", { name: "Day of the week" });
  await expect(ribbon).toBeVisible();
  const refresh = api.hold("GET", "/home");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  try {
    await refresh.reached;
    await expect(ribbon.getByRole("radio", { checked: true })).toHaveAccessibleName(/Thursday/);
    await expect(page.getByText("Thursday, December 10", { exact: true })).toBeVisible();
  } finally {
    refresh.release();
  }

  const nextWeek = api.hold("GET", "/home");
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  try {
    await nextWeek.reached;
    await expect(page.getByRole("status").filter({ hasText: "Finding your menu…" })).toBeAttached();
    await expect(ribbon).toHaveCount(0);
  } finally {
    nextWeek.release();
  }
  await expect(page.getByRole("heading", { name: "This week has no menu yet" })).toBeVisible();
});

test("shows the cached week and refresh error when a same-week date change fails", async ({
  page,
  api,
}) => {
  await page.goto("/");
  const ribbon = page.getByRole("radiogroup", { name: "Day of the week" });
  await expect(ribbon).toBeVisible();
  const failure = api.override("GET", "/home", "abort");
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const notice = page.getByText(
    "We couldn’t refresh your menu. Your last loaded plan is still here.",
  );
  await expect(notice).toBeVisible();
  await expect(ribbon.getByRole("radio", { checked: true })).toHaveAccessibleName(/Thursday/);
  await expect(page.getByText("Thursday, December 10", { exact: true })).toBeVisible();
  failure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(ribbon).toBeVisible();
});

test("opens a recipe from a compact day and restores focus and scroll", async ({ page }) => {
  const days = menu().days;
  const recipe = days.at(-1)!.slots.at(-1)!.meal.name;
  await page.goto("/");
  const button = page.getByRole("region", { name: "Later this week" }).getByRole("button").last();
  await button.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const scrollY = await page.evaluate(() => window.scrollY);
  await button.press("Enter");
  const dialog = page.getByRole("dialog", { name: recipe, exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
});

test("keeps every slot in API order and only marks meal type mismatches", async ({ page, api }) => {
  const wednesday = api.menus[0].days.find((day) => day.date === today)!;
  wednesday.slots.reverse();
  wednesday.slots[0].meal_type_mismatch = true;
  wednesday.slots[1].outside_preferred_days = true;
  const extra = api.menus[0].days[0].slots[0];
  wednesday.slots.push(extra);
  await page.goto("/");
  const selected = page.getByRole("region", { name: "Today", exact: true });
  const buttons = selected.getByRole("button");
  await expect(buttons).toHaveCount(wednesday.slots.length);
  for (const [index, slot] of wednesday.slots.entries()) {
    await expect(buttons.nth(index)).toHaveAccessibleName(
      `View ${slot.meal_type[0].toUpperCase()}${slot.meal_type.slice(1)}: ${slot.meal.name}`,
    );
  }
  await expect(buttons.first()).toHaveAccessibleDescription("Not tagged for this meal time");
  await expect(buttons.nth(1)).toHaveAccessibleDescription("");
  await expect(selected.getByText("Not tagged for this meal time")).toHaveCount(1);
  const boxes = await buttons.evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y } = element.getBoundingClientRect();
      return { x, y };
    }),
  );
  expect(boxes.map(({ y }) => y)).toEqual(boxes.map(() => boxes[0].y));
  for (let index = 1; index < boxes.length; index += 1) {
    expect(boxes[index].x).toBeGreaterThan(boxes[index - 1].x);
  }
});

test(
  "fits the selected day and ribbon in the first viewport",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.goto("/");
    const selected = page.getByRole("region", { name: "Today", exact: true });
    await expect(selected).toBeInViewport({ ratio: 1 });
    const ribbon = page.getByRole("radiogroup", { name: "Day of the week" });
    await expect(ribbon).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("link", { name: "Shopping list" })).toBeInViewport({ ratio: 1 });
  },
);

test(
  "fits both actions of a week without a menu in the first viewport",
  { tag: "@responsive" },
  async ({ page, api }) => {
    api.menus.length = 0;
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.goto("/");
    const plan = page.getByRole("button", { name: "Planear esta semana" });
    const saved = page.getByRole("link", { name: "Ver menús guardados" });
    await expect(plan).toBeInViewport({ ratio: 1 });
    await expect(saved).toBeInViewport({ ratio: 1 });
    const [first, second] = [(await plan.boundingBox())!, (await saved.boundingBox())!];
    if (page.viewportSize()!.width > 900) {
      expect(second.y).toBe(first.y);
      expect(second.x).toBeGreaterThan(first.x + first.width);
    } else {
      expect(second.y).toBeGreaterThan(first.y + first.height);
      expect(second.width).toBe(first.width);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  },
);

test(
  "wraps a long recipe name in Spanish without overflowing",
  { tag: "@responsive" },
  async ({ page, api }) => {
    const name =
      "Calabacitas asadas con frijoles de la olla y salsa de chile poblano con papas doradas";
    api.meals.find((meal) => meal.name === "Oatmeal")!.name = name;
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.goto("/");
    const selected = page.getByRole("region", { name: "Hoy", exact: true });
    const longMeal = selected.getByText(name, { exact: true });
    await expect(longMeal).toBeVisible();
    await expect
      .poll(() =>
        longMeal.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const bounds = element.getBoundingClientRect();
          const lines = Array.from(range.getClientRects());
          return (
            lines.length > 0 &&
            lines.every(
              (line) =>
                line.left >= bounds.left &&
                line.right <= bounds.right + 1 &&
                line.top >= bounds.top &&
                line.bottom <= bounds.bottom,
            )
          );
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { clientWidth, scrollWidth } = document.documentElement;
          return scrollWidth - clientWidth;
        }),
      )
      .toBe(0);
  },
);

for (const { date, days, columns } of [
  { date: "2026-12-09", days: 4, columns: 4 },
  { date: "2026-12-08", days: 5, columns: 3 },
  { date: "2026-12-07", days: 6, columns: 3 },
]) {
  test(
    `lays out ${days} later days with dividers at the row and column boundaries`,
    { tag: "@responsive" },
    async ({ page }) => {
      await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
      await page.goto("/");
      const headings = page
        .getByRole("region", { name: "Later this week" })
        .getByRole("heading", { level: 4 });
      await expect(headings).toHaveCount(days);

      const columnsOnScreen = page.viewportSize()!.width >= 901 ? columns : 1;
      const layout = await headings.evaluateAll((elements) =>
        elements.map((heading) => {
          const group = heading.parentElement!;
          const { x, y } = group.getBoundingClientRect();
          const style = getComputedStyle(group);
          return {
            x,
            y,
            topDivider: parseFloat(style.borderTopWidth) > 0,
            sideDivider: parseFloat(style.borderInlineStartWidth) > 0,
          };
        }),
      );
      for (const [index, group] of layout.entries()) {
        const column = index % columnsOnScreen;
        const firstInRow = layout[index - column];
        expect(group.y).toBe(firstInRow.y);
        expect(group.x).toBe(layout[column].x);
        expect(group.sideDivider).toBe(column > 0);
        expect(group.topDivider).toBe(index >= columnsOnScreen);
        if (column > 0) expect(group.x).toBeGreaterThan(layout[index - 1].x);
        if (index >= columnsOnScreen) {
          expect(group.y).toBeGreaterThan(layout[index - columnsOnScreen].y);
        }
      }
    },
  );
}

test(
  "uses one column for a single later day on wide screens",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-12T12:00:00"));
    await page.goto("/");
    const later = page.getByRole("region", { name: "Later this week" });
    const selected = page.getByRole("region", { name: "Today", exact: true });
    await expect(later.getByRole("heading", { level: 4 })).toHaveCount(1);

    const laterCard = (await later.locator(":scope > div").boundingBox())!;
    const selectedCard = (await selected.locator(":scope > div").boundingBox())!;
    expect(laterCard.x).toBe(selectedCard.x);
    if (page.viewportSize()!.width >= 901) {
      expect(laterCard.width).toBeLessThan(selectedCard.width / 2);
    } else {
      expect(laterCard.width).toBe(selectedCard.width);
    }
  },
);

test(
  "keeps the Spanish week title and shopping link on the same row",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.goto("/");
    const title = page.getByRole("heading", { level: 2, name: "Esta semana" });
    const shopping = page.getByRole("link", { name: "Lista de compras", exact: true });
    await expect(shopping).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const viewport = page.viewportSize()!;
    for (const width of new Set([viewport.width, 360, 375])) {
      await page.setViewportSize({ ...viewport, width });
      const label = width < 375 ? "Compras" : "Lista de compras";
      await expect(shopping.getByText(label, { exact: true })).toBeVisible();

      const titleBox = (await title.boundingBox())!;
      const shoppingBox = (await shopping.boundingBox())!;
      const titleTextRight = await title.evaluate((element) => {
        const text = document.createRange();
        text.selectNodeContents(element);
        return text.getBoundingClientRect().right;
      });
      expect(shoppingBox.x - titleTextRight).toBeGreaterThan(0);
      expect(titleBox.y).toBeLessThan(shoppingBox.y + shoppingBox.height);
      expect(shoppingBox.y).toBeLessThan(titleBox.y + titleBox.height);
      const overflow = await page.evaluate(() => {
        const { clientWidth, scrollWidth } = document.documentElement;
        return scrollWidth - clientWidth;
      });
      expect(overflow).toBe(0);
    }
  },
);

test("aligns day headings, compact meal labels, and empty days on wide screens", async ({
  page,
  api,
}) => {
  api.menus[0].days.find(({ date }) => date === "2026-12-10")!.slots = [];
  await page.goto("/");
  const todayRegion = page.getByRole("region", { name: "Today", exact: true });
  const todayTitle = todayRegion.getByRole("heading", { name: "Today" });
  const todayMeal = todayRegion.getByText("Breakfast", { exact: true });
  const later = page.getByRole("region", { name: "Later this week" });
  const thursday = later.getByRole("heading", { level: 4, name: "Thursday, December 10" });
  const friday = later.getByRole("heading", { level: 4, name: "Friday, December 11" });

  const x = (await todayTitle.boundingBox())!.x;
  expect(Math.abs((await todayMeal.boundingBox())!.x - x)).toBeLessThanOrEqual(1);
  expect((await thursday.getByText("10", { exact: true }).boundingBox())!.x).toBeCloseTo(x, 0);
  const empty = later.getByText("Nothing planned for this day.", { exact: true });
  const emptyTextX = await empty.evaluate((element) => {
    const text = document.createRange();
    text.selectNodeContents(element);
    return text.getBoundingClientRect().left;
  });
  expect(emptyTextX).toBeCloseTo(x, 0);

  const fridayBreakfast = friday.locator("..").getByText("Breakfast", { exact: true });
  const fridayX = (await friday.getByText("11", { exact: true }).boundingBox())!.x;
  expect(Math.abs((await fridayBreakfast.boundingBox())!.x - fridayX)).toBeLessThanOrEqual(1);
});
