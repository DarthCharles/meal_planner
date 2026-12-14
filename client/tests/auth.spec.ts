import type { Page } from "@playwright/test";

import { ticketProducts } from "../src/auth/ticketProducts";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { editorScreen, expect, navigateTo, test } from "./fixtures/app";
import { mealNamed } from "./fixtures/data";

const unauthorized = { status: 401, body: { error: { code: "unauthenticated" } } };
const meal = mealNamed("Tuna salad");

function signIn(page: Page) {
  return page.getByRole("button", { name: "Sign in", exact: true });
}

async function startSignedOut(page: Page, returning = false) {
  await page.addInitScript((knownDevice) => {
    if (!sessionStorage.getItem("mock-auth0-session")) {
      sessionStorage.setItem("mock-auth0-session", "signed-out");
    }
    if (knownDevice) localStorage.setItem("comal.hasSignedIn", "1");
  }, returning);
}

for (const { label, path } of [
  { label: "saved menus", path: "/saved-menus#weeks" },
  { label: "an editor", path: `/meals/${meal.id}/edit?from=bookmark#ingredients` },
  { label: "a preview", path: `/saved-menus?meal=${meal.id}#preview` },
]) {
  test(`returns to ${label} after sign-in`, async ({ page, api }) => {
    await startSignedOut(page);
    await page.goto(path);
    await expect(signIn(page)).toBeVisible();
    expect(api.requests).toHaveLength(0);

    await signIn(page).click();
    if (label === "an editor") {
      await expect(editorScreen(page).getByLabel("Meal name", { exact: true })).toHaveValue(
        meal.name,
      );
    } else if (label === "a preview") {
      await expect(page.getByRole("dialog", { name: meal.name })).toBeVisible();
    } else {
      await expect(page.getByRole("navigation", { name: "Saved weeks" })).toBeVisible();
    }
    await expect(page).toHaveURL(path);
  });
}

test("prints an initialization failure on the returning ticket and permits a fresh sign-in", async ({
  page,
  api,
}) => {
  await startSignedOut(page, true);
  await page.goto("/callback?code=mock&state=mock");
  await expect(page.getByText("Shopping list", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("Sign-in didn’t finish.");
  await page.getByRole("radio", { name: "Español" }).click();
  await expect(page.getByRole("alert")).toHaveText("No se completó.");
  await page.getByRole("radio", { name: "English" }).click();
  expect(api.requests).toHaveLength(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("replaces an unsafe callback destination with Home", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "mock-auth0-transaction",
      JSON.stringify({ returnTo: "//unsafe.invalid/" }),
    );
  });
  await page.goto("/callback?code=mock&state=mock");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
});

test("holds the sign-in action while redirecting and retries after a rejected redirect", async ({
  page,
}) => {
  await startSignedOut(page);
  await page.goto("/");
  const welcome = page.getByText("Plan a delicious week, one meal at a time.");
  await expect(welcome).toBeVisible();
  await page.evaluate(() => {
    window.mockAuth0.holdLogin = true;
  });
  await signIn(page).click();
  await expect(signIn(page)).toBeDisabled();
  await expect(signIn(page)).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(welcome).toBeVisible();

  await page.evaluate(() => {
    window.mockAuth0.holdLogin = false;
    window.mockAuth0.rejectLogin?.();
  });
  await expect(page.getByRole("alert")).toHaveText("Sign-in didn’t finish.");
  await expect(welcome).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("comal.hasSignedIn"))).toBeNull();

  await page.getByRole("radio", { name: "Español" }).click();
  await expect(page.getByRole("alert")).toHaveText("No se completó el inicio de sesión.");
  await page.getByRole("button", { name: "Volver a intentar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Menú", exact: true })).toBeVisible();
});

test("disables sign-in offline and restores it when the connection returns", async ({
  page,
  context,
}) => {
  await startSignedOut(page, true);
  await page.goto("/");
  await page.locator("html").evaluate((html) => html.setAttribute("data-color-scheme", "dark"));
  await expect(signIn(page)).toBeEnabled();
  await expect(page.getByRole("status")).toBeEmpty();
  const buttonPosition = await signIn(page).boundingBox();

  await context.setOffline(true);
  await expect(page.getByRole("status")).toHaveText("You’re offline.");
  await expect(signIn(page)).toBeDisabled();
  await expect(page.getByText("Shopping list", { exact: true })).toBeVisible();
  expect(await signIn(page).boundingBox()).toEqual(buttonPosition);

  await page.getByRole("radio", { name: "Español" }).click();
  const button = page.getByRole("button", { name: "Iniciar sesión", exact: true });
  await expect(page.getByRole("status")).toHaveText("Sin conexión.");
  await expect(button).toBeDisabled();

  await context.setOffline(false);
  await expect(page.getByRole("status")).toBeEmpty();
  await expect(button).toBeEnabled();
});

test("keeps Welcome in an insecure context and shows only the connection alert", async ({
  page,
}) => {
  await startSignedOut(page, true);
  await page.addInitScript(() => {
    Object.defineProperty(window, "isSecureContext", { value: false });
  });
  await page.goto("/");
  const brand = page.getByRole("heading", { level: 1, name: "Comal" });
  const alert = page.getByRole("alert");
  await expect(brand).toBeVisible();
  await expect(page.getByText("Plan a delicious week, one meal at a time.")).toBeVisible();
  await expect(alert).toHaveText(/Sign-in requires HTTPS or localhost/);
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByText(/continue on Auth0/)).toHaveCount(0);

  await page.getByRole("radio", { name: "Español" }).click();
  await expect(page.getByRole("radiogroup", { name: "Idioma" })).toBeVisible();
  await expect(alert).toHaveText(/Para iniciar sesión, necesitas HTTPS o localhost/);

  const { width } = page.viewportSize()!;
  if (width >= 901) {
    const brandBounds = (await brand.boundingBox())!;
    expect(brandBounds.x + brandBounds.width).toBeLessThanOrEqual(width / 2);
    expect((await alert.boundingBox())!.x).toBeGreaterThan(width / 2);
  }
});

test("uses Welcome when storage access is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("mock-auth0-session")) {
      sessionStorage.setItem("mock-auth0-session", "signed-out");
    }
    localStorage.setItem("comal.hasSignedIn", "1");
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage is blocked", "SecurityError");
      },
    });
  });
  await page.goto("/");
  await expect(page.getByText("Plan a delicious week, one meal at a time.")).toBeVisible();
  await signIn(page).click();
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("Plan a delicious week, one meal at a time.")).toBeVisible();
});

test.describe("sign-in date in the device time zone", () => {
  test.use({ timezoneId: "America/Hermosillo" });

  test("switches languages on both compositions and returns to the ticket after signing out", async ({
    page,
  }) => {
    await startSignedOut(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date("2026-12-13T01:00:00Z"));
    await page.goto("/");
    await expect(page.getByText("Plan a delicious week, one meal at a time.")).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Language" })).toBeVisible();
    await expect(page.getByText("You’ll continue on Auth0, then come right back.")).toBeVisible();
    await page.getByRole("radio", { name: "Español" }).press("Space");
    await expect(page.getByText("Planea una semana deliciosa, una comida a la vez.")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Español" })).toBeChecked();
    await page.getByRole("radio", { name: "English" }).click();

    await signIn(page).click();
    await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByText("Your menu and your list are waiting.")).toBeVisible();
    const heading = page.getByText(/^(Shopping list|Lista del súper)$/);
    const ticket = page.locator('[aria-hidden="true"]').filter({ has: heading });
    await expect(ticket.getByText("Shopping list", { exact: true })).toBeVisible();
    await expect(page.getByText("Sat, Dec 12, 2026", { exact: true })).toBeVisible();
    await expect(page.getByText("You’ll continue on Auth0, then come right back.")).toBeVisible();
    await expect(ticket.getByText("3 of 3 in the cart", { exact: true })).toBeVisible();

    const rows = ticket.locator("li");
    await expect(rows).toHaveCount(3);
    const products = await Promise.all(
      (await rows.all()).map(async (row) => {
        const [name, quantity] = await row.locator("span").allTextContents();
        const key = ticketProducts.find((key) => {
          const sample = en.auth.ticket_products[key];
          return sample.name === name && sample.quantity === quantity;
        });
        if (!key) throw new Error(`Unexpected ticket product ${name} (${quantity})`);
        return key;
      }),
    );
    expect(new Set(products).size).toBe(3);

    await page.getByRole("radio", { name: "Español" }).click();
    await expect(page.getByText("Tu menú y tu lista te esperan.")).toBeVisible();
    await expect(ticket.getByText("Lista del súper", { exact: true })).toBeVisible();
    await expect(ticket.getByText("3 de 3 en el carrito", { exact: true })).toBeVisible();
    for (const [index, key] of products.entries()) {
      const product = es.auth.ticket_products[key];
      await expect(rows.nth(index).getByText(product.name, { exact: true })).toBeVisible();
      await expect(rows.nth(index).getByText(product.quantity, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(/sáb\.?[ ,]+12(?: de)?\s+dic\.?(?: de)?\s+2026/i)).toBeVisible();
    await expect(page.getByText("Irás a Auth0 y después volverás a Comal.")).toBeVisible();

    await page.reload();
    await expect(page.getByRole("radio", { name: "Español" })).toBeChecked();
    await expect(page.getByText("Tu menú y tu lista te esperan.")).toBeVisible();
    await page.evaluate(() => localStorage.removeItem("comal.hasSignedIn"));
    await page.reload();
    await expect(page.getByText("Planea una semana deliciosa, una comida a la vez.")).toBeVisible();
    await expect(page.getByText(es.auth.menu_deck.day_1.dinner, { exact: true })).toBeVisible();
    await expect(page.getByText("Lista del súper", { exact: true })).toHaveCount(0);
  });
});

for (const { returning, composition, line } of [
  {
    returning: false,
    composition: "Welcome",
    line: "Planea una semana deliciosa, una comida a la vez.",
  },
  { returning: true, composition: "Returning", line: "Tu menú y tu lista te esperan." },
]) {
  test(
    `${composition} fits the viewport and places the action for the screen width`,
    { tag: "@responsive" },
    async ({ page }) => {
      if (returning && page.viewportSize()?.width === 320) {
        await page.setViewportSize({ width: 320, height: 640 });
      }
      await startSignedOut(page, returning);
      await page.goto("/");
      await page.getByRole("radio", { name: "Español" }).click();
      const brand = page.getByRole("heading", { level: 1, name: "Comal" });
      const intro = page.getByText(line);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(brand).toBeInViewport({ ratio: 1 });
      await expect(intro).toBeInViewport({ ratio: 1 });
      await expect(page.getByText("Irás a Auth0 y después volverás a Comal.")).toBeInViewport({
        ratio: 1,
      });

      const button = page.getByRole("button", { name: "Iniciar sesión", exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
      const viewport = page.viewportSize()!;
      const bounds = (await button.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      if (viewport.width < 901) {
        expect(bounds.y).toBeGreaterThan(viewport.height * 0.7);
      } else {
        const midpoint = viewport.width / 2;
        const left = returning ? page.getByText("Lista del súper", { exact: true }) : brand;
        const leftBounds = (await left.boundingBox())!;
        expect(leftBounds.x + leftBounds.width).toBeLessThanOrEqual(midpoint);
        expect((await intro.boundingBox())!.x).toBeGreaterThan(midpoint);
        expect(bounds.x).toBeGreaterThan(midpoint);
        expect(bounds.width).toBeLessThanOrEqual(400);
      }
      for (const label of ["English", "Español"]) {
        const option = page.getByRole("radio", { name: label });
        await expect(option).toBeInViewport({ ratio: 1 });
        const target = (await option.boundingBox())!;
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
      }

      const overflow = await page.locator("main").evaluate((main) => ({
        horizontal: document.documentElement.scrollWidth > window.innerWidth,
        vertical: main.getBoundingClientRect().bottom > window.innerHeight,
      }));
      expect(overflow).toEqual({ horizontal: false, vertical: false });
    },
  );
}

test("concurrent expired reads share one renewal and replay with the fresh token", async ({
  page,
  api,
}) => {
  const hold = api.hold("GET", "/meals");
  api.override("GET", "/meals", unauthorized, 2);
  await page.goto("/meals");
  await expect.poll(() => api.calls("GET", "/meals").length).toBe(2);
  await page.evaluate(() => {
    window.mockAuth0.holdRenewal = true;
  });
  hold.release();
  await expect.poll(() => page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
  await page.evaluate(() => window.mockAuth0.releaseRenewal?.());

  await expect(page.getByRole("link", { name: meal.name, exact: true })).toBeVisible();
  await expect
    .poll(() => api.calls("GET", "/meals").map(({ headers }) => headers.authorization))
    .toEqual([
      "Bearer initial-token",
      "Bearer initial-token",
      "Bearer renewed-token-1",
      "Bearer renewed-token-1",
    ]);
  expect(await page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
});

test("an expired write keeps the form open and waits for the user to resubmit", async ({
  page,
  api,
}) => {
  api.override("PATCH", "/settings", unauthorized, 1);
  await page.goto("/settings");
  const people = page.getByRole("spinbutton", { name: "People in a new menu" });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await people.fill("4");
  await save.click();
  await expect(page.getByRole("alert")).toHaveText("Your session couldn’t be verified. Try again.");
  await expect(people).toHaveValue("4");
  expect(api.calls("PATCH", "/settings")).toHaveLength(1);

  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  expect(api.calls("PATCH", "/settings").map(({ headers }) => headers.authorization)).toEqual([
    "Bearer initial-token",
    "Bearer renewed-token-1",
  ]);
});

test("clears cached data before signing in again", async ({ page, api }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Today’s menu" })).toBeVisible();
  expect(await cachedQueries(page)).toBeGreaterThan(0);

  const hold = api.hold("GET", "/settings");
  api.override("GET", "/settings", unauthorized, 1);
  await navigateTo(page, "Household");
  await hold.reached;
  await page.evaluate(() => {
    window.mockAuth0.renewalError = "interaction_required";
  });
  hold.release();
  await expect(signIn(page)).toBeVisible();
  await expect(page).toHaveURL("/settings");
  await expect.poll(() => cachedQueries(page)).toBe(0);
  expect(api.calls("GET", "/settings")).toHaveLength(1);
  await signIn(page).click();
  await expect(page.getByRole("spinbutton", { name: "People in a new menu" })).toBeVisible();
  await expect(page).toHaveURL("/settings");
});

test("retries unavailable authentication in the editor without showing example data", async ({
  page,
  api,
}) => {
  api.override(
    "GET",
    "/meal_types",
    { status: 503, body: { error: { code: "authentication_unavailable" } } },
    1,
  );
  await page.goto("/meals/new");
  const editor = editorScreen(page);
  await expect(
    editor.getByText("We couldn’t verify your session right now. Try again in a moment."),
  ).toBeVisible();
  await expect(editor.getByText(/Showing examples/)).toHaveCount(0);
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(editor.getByLabel("Meal name", { exact: true })).toBeVisible();
});

test("a catalog authentication failure preserves the draft through retry", async ({
  page,
  api,
}) => {
  api.override("GET", "/units", "abort", 1);
  const path = `/meals/${meal.id}/edit`;
  await page.goto(path);
  const editor = editorScreen(page);
  const name = editor.getByLabel("Meal name", { exact: true });
  const save = editor.getByRole("button", { name: "Update meal", exact: true });
  const retry = editor.getByRole("button", { name: "Try again", exact: true });
  await name.fill("Unsaved recipe");
  await expect(save).toBeDisabled();

  api.override(
    "GET",
    "/units",
    { status: 503, body: { error: { code: "authentication_unavailable" } } },
    1,
  );
  await retry.click();
  await expect(
    editor.getByText("We couldn’t verify your session right now. Try again in a moment."),
  ).toBeVisible();
  await expect(editor.getByText(/Showing examples/)).toHaveCount(0);
  await expect(name).toHaveValue("Unsaved recipe");
  await expect(save).toBeDisabled();

  await retry.click();
  await expect(save).toBeEnabled();
  await expect(name).toHaveValue("Unsaved recipe");
  expect(api.calls("PUT", `/meals/${meal.id}`)).toHaveLength(0);
});

async function cachedQueries(page: Page) {
  return page.evaluate(async () => {
    const modulePath = "/src/queryClient.ts";
    const { queryClient }: typeof import("../src/queryClient") = await import(modulePath);
    return queryClient.getQueryCache().getAll().length;
  });
}

test("signing out clears the other tab’s data and discards its draft", async ({
  page,
  context,
}) => {
  await page.goto("/settings");
  await expect(page.getByRole("spinbutton", { name: "People in a new menu" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/meals/new");
  const name = editorScreen(other).getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(other)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(signIn(other)).toBeVisible();
  await expect(other).toHaveURL("/meals/new");
  await expect(editorScreen(other)).toHaveCount(0);
  await expect.poll(() => cachedQueries(other)).toBe(0);
  expect(await other.evaluate(() => window.mockAuth0.localLogouts)).toBe(1);

  await signIn(other).click();
  await expect(name).toHaveValue("");
});
