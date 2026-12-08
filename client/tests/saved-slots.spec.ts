import { editorScreen, expect, navigateTo, test } from "./fixtures/app";

test("renders configured and legacy saved slots in server order", async ({ page, api }) => {
  const today = api.menus[0].days[2];
  const [breakfast, lunch, dinner] = today.meals;
  today.meals = [
    { ...dinner, meal_type_id: 4, meal_type: "Afternoon tea", meal_types: ["Afternoon tea"] },
    lunch,
    { ...breakfast, meal_type_id: null, meal_type: null },
    { ...api.meals[0], id: 4, name: "Older recipe" },
  ];

  await page.goto("/");
  const hero = page.getByRole("region", { name: "Today’s menu" });
  const wednesday = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Wednesday", exact: true }),
  });
  const names = [
    "View Afternoon tea: Avena cocida",
    "View Lunch: Calabacitas con queso",
    "View Meal: Huevos a la mexicana",
    "View Meal: Older recipe",
  ];
  for (const section of [hero, wednesday]) {
    const rows = section.getByRole("button");
    await expect(rows).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expect(rows.nth(index)).toBeVisible();
      await expect(rows.nth(index)).toHaveAccessibleName(name);
    }
    await expect(section.getByText("Afternoon tea", { exact: true })).toBeVisible();
    await expect(section.getByText("Meal", { exact: true })).toHaveCount(2);
  }
  await page.getByRole("button", { name: "Edit menu", exact: true }).click();
  await expect(wednesday.getByRole("button", { name: /^Edit Wednesday / })).toHaveCount(2);
  await expect(
    wednesday.getByRole("button", { name: "Edit Wednesday Afternoon tea" }),
  ).toBeVisible();
  await expect(wednesday.getByRole("button", { name: "Edit Wednesday lunch" })).toBeVisible();
  await wednesday.getByRole("button", { name: "View Meal: Older recipe" }).click();
  await expect(page.getByRole("dialog", { name: "Older recipe" })).toBeVisible();
});

test("keeps a lunch-only saved slot through recipe preview and editing", async ({ page, api }) => {
  const today = api.menus[0].days[2];
  const lunch = today.meals[1];
  today.meals = [lunch];
  const originalName = "View Lunch: Calabacitas con queso";
  const updatedName = "View Lunch: Squash with queso fresco";

  await page.goto("/");
  const hero = page.getByRole("region", { name: "Today’s menu" });
  const wednesday = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Wednesday", exact: true }),
  });
  await expect(hero.getByRole("button")).toHaveCount(1);
  await expect(hero.getByRole("button", { name: originalName, exact: true })).toBeVisible();
  await expect(wednesday.getByRole("button", { name: originalName, exact: true })).toBeVisible();

  await navigateTo(page, "Saved Menus");
  const savedRow = wednesday.getByRole("button", { name: originalName, exact: true });
  await savedRow.click();
  const preview = page.getByRole("dialog", { name: "Calabacitas con queso" });
  await expect(preview.getByText(lunch.description)).toBeVisible();
  await preview.getByRole("button", { name: "Edit meal", exact: true }).click();
  const editor = editorScreen(page);
  await editor.getByLabel("Meal name", { exact: true }).fill("Squash with queso fresco");
  await editor.getByRole("button", { name: "Lunch", exact: true }).click();
  await editor.getByRole("button", { name: "Update meal", exact: true }).click();

  const updatedPreview = page.getByRole("dialog", { name: "Squash with queso fresco" });
  await updatedPreview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(wednesday.getByRole("button", { name: updatedName, exact: true })).toBeVisible();
  await navigateTo(page, "My menu");
  await expect(hero.getByText("Lunch", { exact: true })).toBeVisible();
  await expect(hero.getByRole("button", { name: updatedName, exact: true })).toBeVisible();
  await expect(wednesday.getByRole("button", { name: updatedName, exact: true })).toBeVisible();

  expect(api.saves[0].body.meal_type_ids).toEqual([3]);
  expect(api.menus[0].days[2].meals[0]).toMatchObject({
    assignment_id: lunch.assignment_id,
    meal_type_id: lunch.meal_type_id,
    meal_type: lunch.meal_type,
  });
  await page.reload();
  await expect(hero.getByRole("button", { name: updatedName, exact: true })).toBeVisible();
});
