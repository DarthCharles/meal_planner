import type { Page } from "@playwright/test";

import { ticketProducts } from "../src/auth/ticketProducts";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import {
  advanceShoppingListPoll,
  editorScreen,
  expect,
  navigateTo,
  openConnectedShoppingList,
  test,
} from "./fixtures/app";
import { contracts, mealNamed, menuId, startedList } from "./fixtures/data";

const shoppingPath = `/menus/${menuId}/shopping-list`;
const listPath = `/menus/${menuId}/shopping_list`;
const ticketPath = contracts.realtime.issueTicket.request.path;
const unauthorized = { status: 401, body: { error: { code: "unauthenticated" } } };
const meal = mealNamed("Tuna salad");
const accountRequired = contracts.authentication.accountRequired.response;
const authEmail = "signed-in@example.test";
const longEmail =
  "acomalmemberwithanunusuallylongsignedinemailaddress@" +
  "anunusuallylonghouseholdname.example.test";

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
      await expect(page.getByRole("heading", { name: "Saved menus", exact: true })).toBeVisible();
    }
    await expect(page).toHaveURL(path);
  });
}

test("Back after sign-in returns to the page before the signed-out deep link", async ({ page }) => {
  const path = "/saved-menus#weeks";
  await startSignedOut(page);
  await page.goto("/offline.html");
  await page.goto(path);
  await signIn(page).click();
  await expect(page.getByRole("heading", { name: "Saved menus", exact: true })).toBeVisible();
  await expect(page).toHaveURL(path);

  await page.goBack();
  await expect(page).toHaveURL("/offline.html");
});

for (const { previous, locale, encodedLocale, language, signInLabel } of [
  {
    previous: "en",
    locale: "es-419 es",
    encodedLocale: "es-419+es",
    language: "Español",
    signInLabel: es.auth.sign_in,
  },
  {
    previous: "es",
    locale: "en",
    encodedLocale: "en",
    language: "English",
    signInLabel: en.auth.sign_in,
  },
]) {
  test(`authorizes in ${language} after changing the sign-in language`, async ({ page }) => {
    await startSignedOut(page);
    await page.addInitScript((initial) => localStorage.setItem("comal.locale", initial), previous);
    await page.goto("/");
    await page.getByRole("radio", { name: language }).click();

    await page.evaluate(() => {
      window.mockAuth0.holdLogin = true;
    });
    await page.getByRole("button", { name: signInLabel, exact: true }).click();
    const authorize = new URL((await page.evaluate(() => window.mockAuth0.authorizeUrl))!);
    expect(authorize.pathname).toBe("/authorize");
    expect(authorize.searchParams.get("ui_locales")).toBe(locale);
    expect(authorize.search.slice(1).split("&")).toContain(`ui_locales=${encodedLocale}`);
    expect(authorize.searchParams.get("audience")).toBe("mock-api");
    expect(authorize.searchParams.get("redirect_uri")).toBe(new URL("/callback", page.url()).href);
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
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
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
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
});

test("checks the member's account before mounting the app", async ({ page, api }) => {
  const hold = api.hold("GET", "/me");
  await page.goto("/");
  try {
    await hold.reached;
    await expect(page.getByRole("status")).toHaveText(en.auth.checking_account);
    await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("comal.hasSignedIn"))).toBeNull();
    expect(api.requests.map(({ path }) => path)).toEqual(["/me"]);
  } finally {
    hold.release();
  }
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
  expect(api.calls("GET", "/me")).toHaveLength(1);
});

for (const [locale, messages] of [
  ["en", en],
  ["es", es],
] as const) {
  test(`shows no access on the initial account check in ${locale}`, async ({ page, api }) => {
    await page.addInitScript((language) => localStorage.setItem("comal.locale", language), locale);
    api.override("GET", "/me", accountRequired);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: messages.auth.no_account_title })).toBeVisible();
    await expect(page.getByText(messages.errors.account_required, { exact: true })).toBeVisible();
    await expect(page.getByText(authEmail, { exact: true })).toBeVisible();
    const accessibleMain = await page.getByRole("main").ariaSnapshot();
    expect(accessibleMain).toContain(messages.auth.signed_in_as.replace("%{identity}", authEmail));
    expect(accessibleMain.split(authEmail)).toHaveLength(2);
    expect(accessibleMain).not.toContain(messages.auth.place_card_status);
    await expect(page.getByRole("button")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: messages.auth.sign_out, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("radiogroup")).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(0);
    await expect.poll(() => cachedQueries(page)).toBe(0);
    expect(api.requests.map(({ path }) => path)).toEqual(["/me"]);
  });

  test(
    `the place card fits the viewport in ${locale}`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      const { width, height } = page.viewportSize()!;
      const email = width === 320 ? longEmail : authEmail;
      await page.addInitScript(
        ({ locale, email }) => {
          localStorage.setItem("comal.locale", locale);
          sessionStorage.setItem("mock-auth0-email", email);
        },
        { locale, email },
      );
      api.override("GET", "/me", accountRequired);
      await page.goto("/");
      const pageHeading = page.getByRole("heading", {
        level: 1,
        name: messages.auth.no_account_title,
      });
      const signOut = page.getByRole("button", { name: messages.auth.sign_out, exact: true });
      const card = page.getByTestId("place-card");
      const emailLine = page.getByText(email, { exact: true });
      await expect(pageHeading).toBeInViewport({ ratio: 1 });
      await expect(signOut).toBeInViewport({ ratio: 1 });
      await expect(card).toBeInViewport({ ratio: 1 });
      await expect(emailLine).toBeInViewport({ ratio: 1 });

      const mainBounds = (await page.getByRole("main").boundingBox())!;
      const cardBounds = (await card.boundingBox())!;
      const buttonBounds = (await signOut.boundingBox())!;
      const headingBounds = (await pageHeading.boundingBox())!;
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const emailOverflows = await emailLine.evaluate(
        (line) => line.scrollWidth > line.clientWidth,
      );
      expect(emailOverflows).toBe(false);
      expect(cardBounds.x).toBeGreaterThan(mainBounds.x);
      if (width >= 901) {
        expect(cardBounds.x + cardBounds.width).toBeLessThanOrEqual(width / 2);
        expect(headingBounds.x).toBeGreaterThan(width / 2);
      } else {
        expect(cardBounds.x + cardBounds.width).toBeLessThan(mainBounds.x + mainBounds.width);
        expect(headingBounds.y).toBeGreaterThan(cardBounds.y + cardBounds.height);
        expect(buttonBounds.y).toBeGreaterThan(height * 0.7);
      }

      if (width === 320) {
        await page.setViewportSize({ width, height: 568 });
        await expect(pageHeading).toBeInViewport({ ratio: 1 });
        await expect(signOut).toBeInViewport({ ratio: 1 });
      }
    },
  );
}

test("shows the place card fallback when Auth0 has no email", async ({ page, api }) => {
  await page.addInitScript(() => sessionStorage.setItem("mock-auth0-email", ""));
  api.override("GET", "/me", accountRequired);
  await page.goto("/");
  await expect(page.getByText(en.auth.place_card_you, { exact: true })).toBeVisible();
  const accessibleMain = await page.getByRole("main").ariaSnapshot();
  expect(accessibleMain).not.toContain("Signed in as");
});

for (const { name, nickname, expected } of [
  { name: "Ana López", nickname: "Ana", expected: "Ana López" },
  { name: "", nickname: "Ana", expected: "Ana" },
]) {
  test(`shows ${name ? "the name" : "the nickname"} when Auth0 has no email`, async ({
    page,
    api,
  }) => {
    await page.addInitScript(
      ({ name, nickname }) => {
        sessionStorage.setItem("mock-auth0-email", "");
        sessionStorage.setItem("mock-auth0-name", name);
        sessionStorage.setItem("mock-auth0-nickname", nickname);
      },
      { name, nickname },
    );
    api.override("GET", "/me", accountRequired);
    await page.goto("/");

    await expect(page.getByText(expected, { exact: true })).toBeVisible();
    const accessibleMain = await page.getByRole("main").ariaSnapshot();
    expect(accessibleMain).toContain(en.auth.signed_in_as.replace("%{identity}", expected));
    expect(accessibleMain.split(expected)).toHaveLength(2);
  });
}

test("returns to Welcome after signing out of a first session without access", async ({
  page,
  api,
}) => {
  await startSignedOut(page);
  api.override("GET", "/me", accountRequired);
  await page.goto("/");
  await signIn(page).click();
  await expect(page.getByRole("heading", { name: en.auth.no_account_title })).toBeVisible();

  await page.getByRole("button", { name: en.auth.sign_out, exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByText(en.app.description, { exact: true })).toBeVisible();
  await expect(page.getByText(en.auth.returning_line, { exact: true })).toHaveCount(0);
});

for (const { reply, message } of [
  {
    reply: contracts.authentication.authenticationUnavailable.response,
    message: en.errors.authentication_unavailable,
  },
  { reply: { status: 500 }, message: en.errors.unknown },
]) {
  test(`lets a member retry a ${reply.status} while checking their account`, async ({
    page,
    api,
  }) => {
    const failure = api.override("GET", "/me", reply);
    await page.goto("/");
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    expect(api.requests.map(({ path }) => path)).toEqual(["/me"]);
    failure.stop();
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
    expect(api.calls("GET", "/me")).toHaveLength(2);
  });
}

test("requires sign-in when the account check returns a second 401", async ({ page, api }) => {
  api.override("GET", "/me", unauthorized);
  await page.goto("/");
  await expect(signIn(page)).toBeVisible();
  expect(api.requests.map(({ path }) => path)).toEqual(["/me", "/me"]);
  expect(await page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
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
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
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
    const today = page.getByRole("region", { name: "Today", exact: true });
    await expect(today.getByText("Saturday, December 12", { exact: true })).toBeVisible();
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

test("an expired settings write rolls back and waits for the user to try again", async ({
  page,
  api,
}) => {
  api.override("PATCH", "/settings", unauthorized, 1);
  await page.goto("/settings");
  const increase = page.getByRole("button", { name: "Cook for one more person" });
  await increase.click();
  await expect(page.getByRole("alert")).toHaveText("Your session couldn’t be verified. Try again.");
  await expect(page.getByText("1 person", { exact: true })).toBeVisible();
  expect(api.calls("PATCH", "/settings")).toHaveLength(1);

  await increase.click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  expect(api.calls("PATCH", "/settings").map(({ headers }) => headers.authorization)).toEqual([
    "Bearer initial-token",
    "Bearer renewed-token-1",
  ]);
});

test("clears cached data before signing in again", async ({ page, api }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Today", exact: true })).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Cook for one more person" })).toBeVisible();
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

test("an account denial during a save discards the draft and clears the cache", async ({
  page,
  api,
}) => {
  const path = `/meals/${meal.id}`;
  await page.goto(`${path}/edit`);
  const editor = editorScreen(page);
  const name = editor.getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(page)).toBeGreaterThan(0);

  const denial = api.override("PUT", path, accountRequired);
  await editor.getByRole("button", { name: "Update meal", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  await expect(editor).toHaveCount(0);
  await expect.poll(() => cachedQueries(page)).toBe(0);
  expect(api.calls("PUT", path)).toHaveLength(1);
  expect(api.calls("GET", "/me")).toHaveLength(1);
  expect(await page.evaluate(() => window.mockAuth0.renewals)).toBe(0);

  denial.stop();
  const requests = api.requests.length;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
  });
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  expect(api.requests).toHaveLength(requests);
  expect(await cachedQueries(page)).toBe(0);
});

test("renews an expired ticket POST and connects on the next attempt", async ({ page, api }) => {
  await page.clock.install();
  api.override("POST", ticketPath, unauthorized, 1);
  await page.goto(shoppingPath);
  await expect.poll(() => page.evaluate(() => window.mockAuth0.renewals)).toBe(1);
  await page.clock.fastForward(1000);
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
  expect(api.calls("POST", ticketPath).map(({ headers }) => headers.authorization)).toEqual([
    "Bearer initial-token",
    "Bearer renewed-token-1",
  ]);
  expect(api.cable.tickets()).toEqual([expect.any(String)]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const trigger of ["remote disconnect", "checklist read"] as const) {
  test(`losing account access through a ${trigger} ends shopping sync`, async ({ page, api }) => {
    await page.clock.install();
    api.shoppingLists[menuId] = startedList();
    await openConnectedShoppingList(page, api);
    const reads = api.calls("GET", listPath).length;

    api.accountDeleted = true;
    const remote = trigger === "remote disconnect";
    if (remote) {
      const denial = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === ticketPath &&
          response.request().method() === "POST" &&
          response.status() === 403,
      );
      await api.cable.disconnect("remote");
      await page.clock.fastForward(1000);
      await denial;
    } else {
      await advanceShoppingListPoll(page);
    }
    await expect(page.getByRole("heading", { name: en.auth.no_account_title })).toBeVisible();
    expect(api.calls("GET", listPath)).toHaveLength(reads + (remote ? 0 : 1));
    await expect.poll(() => api.cable.subscriptions()).toEqual([]);

    const requests = api.requests.length;
    await page.clock.fastForward(60_000);
    expect(api.requests).toHaveLength(requests);
    expect(api.calls("POST", ticketPath)).toHaveLength(remote ? 2 : 1);
  });
}

test("signing out closes both tabs' shopping sockets and stops ticket requests", async ({
  page,
  context,
  api,
}) => {
  await page.clock.install();
  await page.goto(shoppingPath);
  await expect.poll(() => api.cable.subscriptions()).toEqual([{ menu_id: menuId }]);
  const other = await context.newPage();
  await other.goto(shoppingPath);
  await expect
    .poll(() => api.cable.subscriptions())
    .toEqual([{ menu_id: menuId }, { menu_id: menuId }]);

  await page.getByRole("button", { name: en.app_header.menu, exact: true }).click();
  await page.getByRole("button", { name: en.auth.sign_out, exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(signIn(other)).toBeVisible();
  await expect.poll(() => api.cable.subscriptions()).toEqual([]);
  expect(await other.evaluate(() => window.mockAuth0.localLogouts)).toBe(1);

  await page.clock.fastForward(60_000);
  expect(api.calls("POST", ticketPath)).toHaveLength(2);
  expect(api.cable.tickets()).toEqual([expect.any(String), expect.any(String)]);
  expect(new Set(api.cable.tickets()).size).toBe(2);
});

test("signing out from no access also signs out the other tab", async ({ page, context, api }) => {
  const denial = api.override("GET", "/me", accountRequired);
  await page.goto("/");
  const signOut = page.getByRole("button", { name: "Sign out", exact: true });
  await expect(signOut).toBeVisible();
  denial.stop();

  const other = await context.newPage();
  await other.goto("/meals/new");
  const name = editorScreen(other).getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(other)).toBeGreaterThan(0);

  await page.evaluate(() => {
    window.mockAuth0.holdLogout = true;
  });
  await signOut.click();
  await expect(signOut).toBeDisabled();
  await expect(signOut).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("status")).toHaveText(en.auth.signing_out);
  await expect(signIn(other)).toBeVisible();
  await expect(editorScreen(other)).toHaveCount(0);
  await expect.poll(() => cachedQueries(other)).toBe(0);
  expect(await other.evaluate(() => window.mockAuth0.localLogouts)).toBe(1);
  await page.evaluate(() => window.mockAuth0.releaseLogout?.());
  await expect(signIn(page)).toBeVisible();

  await signIn(other).click();
  await expect(name).toHaveValue("");
});

test("reports sign-out failure on the no-access screen and allows another attempt", async ({
  page,
  api,
}) => {
  api.override("GET", "/me", accountRequired);
  await page.goto("/");
  const signOut = page.getByRole("button", { name: en.auth.sign_out, exact: true });
  await expect(signOut).toBeVisible();
  await page.evaluate(() => {
    window.mockAuth0.rejectLogout = true;
  });

  await signOut.click();
  await expect(page.getByRole("alert")).toHaveText(en.auth.sign_out_failed);
  await expect(signOut).toBeEnabled();
  await expect(page.getByRole("status")).toBeEmpty();

  await page.evaluate(() => {
    window.mockAuth0.rejectLogout = false;
  });
  await signOut.click();
  await expect(signIn(page)).toBeVisible();
});

test("signing out clears the other tab’s data and discards its draft", async ({
  page,
  context,
}) => {
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Cook for one more person" })).toBeVisible();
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
