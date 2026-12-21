import type { Page } from "@playwright/test";

import { cancelEditor, editorScreen, expect, openEditorFromIndex, test } from "./fixtures/app";

async function openMealPreview(page: Page) {
  await page.goto("/");
  const trigger = page
    .getByRole("button", { name: "View Breakfast: Oatmeal", exact: true })
    .first();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Oatmeal", exact: true });
  await expect(dialog).toBeVisible();
  return { dialog, trigger };
}

test("contains preview focus and restores the meal trigger after Escape", async ({ page }) => {
  const { dialog, trigger } = await openMealPreview(page);
  await expect(dialog.getByRole("heading", { name: "Oatmeal", exact: true })).toBeFocused();
  const first = dialog.getByRole("button", { name: "Close", exact: true });
  const last = dialog.getByRole("button", { name: "Edit meal", exact: true });
  await first.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test(
  "positions the preview for the viewport and lets a phone user swipe it closed",
  { tag: "@responsive" },
  async ({ page }) => {
    const { dialog } = await openMealPreview(page);
    const { width, height } = page.viewportSize()!;
    const isDrawer = width < 760;
    await expect
      .poll(async () => (await dialog.boundingBox())?.width ?? 0)
      .toBeGreaterThan(isDrawer ? width - 2 : 700);
    await expect
      .poll(async () => {
        const bounds = await dialog.boundingBox();
        if (!bounds) return Infinity;
        return isDrawer
          ? Math.abs(bounds.y + bounds.height - height)
          : Math.abs(bounds.y + bounds.height / 2 - height / 2);
      })
      .toBeLessThanOrEqual(2);

    await page.evaluate(() => {
      localStorage.setItem("comal.locale", "es");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "comal.locale",
          newValue: "es",
          storageArea: localStorage,
        }),
      );
    });
    const close = dialog.getByRole("button", { name: "Cerrar", exact: true });
    await expect(close).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close", exact: true })).toHaveCount(0);
    if (isDrawer) {
      const handle = (await dialog.locator('[data-slot="drawer-handle"]').boundingBox())!;
      const x = handle.x + handle.width / 2;
      const y = handle.y + handle.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 110, { steps: 5 });
      await page.mouse.up();
    } else {
      await close.click();
    }
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: /Ver .*: Oatmeal/ }).first()).toBeFocused();
  },
);

test("only dismisses a preview when the pointer starts on its backdrop", async ({ page }) => {
  const { dialog, trigger } = await openMealPreview(page);
  const title = dialog.getByRole("heading", { name: "Oatmeal", exact: true });
  const box = (await title.boundingBox())!;
  await page.mouse.move(box.x + 3, box.y + 3);
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("opens creation as a page and allows cancel while reference data loads", async ({
  page,
  api,
}) => {
  const { release } = api.hold("GET", "/units");
  await page.goto("/meals");
  const trigger = page.getByRole("button", { name: "Add", exact: true });
  await trigger.click();
  await expect(page).toHaveURL("/meals/new");
  await expect(
    editorScreen(page).getByRole("heading", { name: "A new favorite", exact: true }),
  ).toBeFocused();
  await expect(editorScreen(page).getByText("Loading meal options…")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await cancelEditor(page);
  await expect(trigger).toBeFocused();
  release();
  expect(api.calls("POST", "/meals")).toEqual([]);
});

test("protects an unsaved editor on browser Back and allows keeping the draft", async ({
  page,
}) => {
  await page.goto("/meals");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await editorScreen(page).getByLabel("Meal name", { exact: true }).fill("Keep this draft");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL("/meals/new");
  await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toHaveValue(
    "Keep this draft",
  );
  await cancelEditor(page);
  await expect(page).toHaveURL("/meals");
});

test("an old save cannot leave a subsequently opened editor", async ({ page, api }) => {
  const { release } = api.hold("PUT", /^\/meals\//);
  await page.goto("/meals");
  await openEditorFromIndex(page, "Oatmeal", "Edit meal");
  await editorScreen(page).getByLabel("Meal name", { exact: true }).fill("First draft");
  await editorScreen(page).getByRole("button", { name: "Update meal", exact: true }).click();
  await expect(
    editorScreen(page).getByRole("button", { name: "Saving…", exact: true }),
  ).toBeDisabled();
  await cancelEditor(page);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await editorScreen(page).getByLabel("Meal name", { exact: true }).fill("Second draft");
  release();
  await expect(
    page.getByRole("link", { name: "First draft", exact: true, includeHidden: true }),
  ).toHaveCount(1);
  await expect(page).toHaveURL("/meals/new");
  await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toHaveValue(
    "Second draft",
  );
});

test("keeps a draft on resize and ignores its close callback after replacing the dialog", async ({
  page,
}) => {
  await page.goto("/tests/fixtures/dialog-harness.html");
  const trigger = page.getByRole("button", {
    name: "Open test dialog",
    exact: true,
  });
  await trigger.click();
  const draft = page.getByLabel("Draft", { exact: true });
  await draft.fill("Changed draft");
  await page.setViewportSize({ width: 740, height: 900 });
  await expect(draft).toHaveValue("Changed draft");
  await expect(draft).toBeFocused();
  await page.getByRole("button", { name: "Replace dialog", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const replacement = page.getByRole("dialog", { name: "Second dialog" });
  await expect(replacement.getByRole("heading", { name: "Second dialog" })).toBeFocused();
  await expect(draft).toHaveValue("Fresh draft");
  await page.getByRole("button", { name: "Invoke previous close", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Second dialog" })).toBeVisible();
  await page.getByRole("button", { name: "Close through context", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("the header menu focuses the current page and returns focus on Escape", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Menu", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Navigation menu", exact: true });
  const homeLink = menu.getByRole("link", { name: "My Menu", exact: true });
  await expect(homeLink).toBeFocused();
  await expect(menu.getByRole("link")).toHaveCount(5);
  await expect(menu.getByRole("button", { name: "Close", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test(
  "tapping the edge of a navigation link opens that link",
  { tag: "@responsive" },
  async ({ page }) => {
    test.skip(
      !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
      "Expanded touch targets only apply to coarse pointers.",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/ingredients");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const home = page.getByRole("link", { name: "My Menu", exact: true });
    await expect(home).toBeVisible();
    const box = (await home.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 1);
    await expect(page).toHaveURL("/");
  },
);
