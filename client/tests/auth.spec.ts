import type { Page } from "@playwright/test";

import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import {
  advanceShoppingListPoll,
  editorScreen,
  expect,
  type MockApi,
  navigateTo,
  openConnectedShoppingList,
  test,
} from "./fixtures/app";
import { contracts, mealNamed, menuId, startedList } from "./fixtures/data";

const shoppingPath = `/menus/${menuId}/shopping-list`;
const listPath = `/menus/${menuId}/shopping_list`;
const ticketPath = contracts.realtime.issueTicket.request.path;
const { unauthenticated } = contracts.authentication;
const meal = mealNamed("Tuna salad");
const serverError = { status: 500, body: { error: { code: "internal_error" } } };
const noAccessReasons = ["no_account", "email_in_use"] as const;

function signIn(page: Page) {
  return page.getByRole("button", { name: "Sign in", exact: true });
}

function today(page: Page) {
  return page.getByRole("region", { name: "Today", exact: true });
}

async function signOutFromMenu(page: Page) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
}

/** Cancels the visit to Auth0's logout address, so the page stays as it was leaving. */
async function abortSignOutPage(page: Page) {
  await page.route(/\/v2\/logout/, (route) => route.abort("aborted"));
  return {
    left: page.waitForEvent("requestfailed", (request) => request.url().includes("/v2/logout")),
  };
}

const paths = (api: MockApi) => api.requests.map(({ path }) => path);

/** A closed session holds no data, and nothing that happens to the page asks for more. */
async function expectSessionClosed(page: Page, api: MockApi) {
  await expect(signIn(page)).toBeVisible();
  await expect.poll(() => cachedQueries(page)).toBe(0);
  const requests = api.requests.length;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
  });
  await expect(signIn(page)).toBeEnabled();
  expect(api.requests).toHaveLength(requests);
}

for (const { label, path } of [
  { label: "saved menus", path: "/saved-menus#weeks" },
  { label: "an editor", path: `/meals/${meal.id}/edit?from=bookmark#ingredients` },
  { label: "a preview", path: `/saved-menus?meal=${meal.id}#preview` },
]) {
  test(`returns to ${label} after sign-in`, async ({ page, api }) => {
    api.signedIn = false;
    await page.goto(path);
    await expect(signIn(page)).toBeVisible();
    expect(paths(api)).toEqual(["/me"]);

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
    expect(api.calls("GET", "/auth/sign_in")[0].query.get("return_to")).toBe(path);
  });
}

test("Back after sign-in returns to the page before the signed-out deep link", async ({
  page,
  api,
}) => {
  const path = "/saved-menus#weeks";
  api.signedIn = false;
  await page.goto("/offline.html");
  await page.goto(path);
  await signIn(page).click();
  await expect(page.getByRole("heading", { name: "Saved menus", exact: true })).toBeVisible();
  await expect(page).toHaveURL(path);

  await page.goBack();
  await expect(page).toHaveURL("/offline.html");
});

for (const { previous, locale, language, signInLabel } of [
  { previous: "en", locale: "es", language: "Español", signInLabel: es.auth.sign_in },
  { previous: "es", locale: "en", language: "English", signInLabel: en.auth.sign_in },
]) {
  test(`holds the action and signs in with ${language} after changing language`, async ({
    page,
    api,
  }) => {
    api.signedIn = false;
    await page.addInitScript((initial) => localStorage.setItem("comal.locale", initial), previous);
    await page.goto("/");
    await page.getByRole("button", { name: language }).click();

    // Cancelling the navigation keeps the browser here, where the pending action stays visible.
    let requested: URL | undefined;
    await page.route("**/api/auth/sign_in?*", (route) => {
      requested = new URL(route.request().url());
      return route.abort("aborted");
    });
    const button = page.getByRole("button", { name: signInLabel, exact: true });
    await button.click();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
    expect(requested?.searchParams.get("locale")).toBe(locale);
  });
}

test("a refresh keeps the person signed in, without a sign-in screen", async ({ page, api }) => {
  await page.goto("/");
  await expect(today(page)).toBeVisible();
  await page.reload();
  await expect(today(page)).toBeVisible();
  await expect(signIn(page)).toHaveCount(0);
  expect(api.calls("GET", "/me")).toHaveLength(2);
  expect(paths(api).filter((path) => path.startsWith("/auth/"))).toEqual([]);
});

for (const reason of noAccessReasons) {
  test(`a signed-in member with a stale ${reason} result gets the app and a clean address`, async ({
    page,
  }) => {
    await page.goto("/offline.html");
    await page.goto(`/?sign_in=${reason}`);
    await expect(today(page)).toBeVisible();
    await expect(page).toHaveURL("/");

    await page.goBack();
    await expect(page).toHaveURL("/offline.html");
  });
}

test("a stale failed sign-in leaves no trace when the session ends later", async ({
  page,
  api,
}) => {
  await page.goto("/settings?sign_in=failed&from=bookmark#people");
  const increase = page.getByRole("button", { name: "Cook for one more person" });
  await expect(increase).toBeVisible();
  await expect(page).toHaveURL("/settings?from=bookmark#people");

  api.signedIn = false;
  await increase.click();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await signIn(page).click();
  await expect(increase).toBeVisible();
  expect(api.calls("GET", "/auth/sign_in")[0].query.get("return_to")).toBe(
    "/settings?from=bookmark#people",
  );
});

test("a signed-out page restored from the back/forward cache checks again", async ({
  page,
  api,
}) => {
  api.signedIn = false;
  await page.goto("/");
  await expect(signIn(page)).toBeVisible();

  // Signed in since, in another tab. The event is what a restored page receives.
  api.signedIn = true;
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await expect(today(page)).toBeVisible();
});

test("reports a failed sign-in in either language and tries again from Home", async ({
  page,
  api,
}) => {
  api.signedIn = false;
  await page.goto("/?sign_in=failed");
  await expect(page.getByRole("alert")).toHaveText(en.auth.sign_in_failed);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("alert")).toHaveText(es.auth.sign_in_failed);
  await page.getByRole("button", { name: "English" }).click();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(today(page)).toBeVisible();
  await expect(page).toHaveURL("/");
  expect(api.calls("GET", "/auth/sign_in")[0].query.get("return_to")).toBe("/");
});

test("checks the member's account before mounting the app", async ({ page, api }) => {
  const hold = api.hold("GET", "/me");
  await page.goto("/");
  try {
    await hold.reached;
    await expect(page.getByRole("status")).toHaveText(en.auth.checking_account);
    await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
    expect(paths(api)).toEqual(["/me"]);
  } finally {
    hold.release();
  }
  await expect(today(page)).toBeVisible();
  expect(api.calls("GET", "/me")).toHaveLength(1);
});

for (const [locale, messages] of [
  ["en", en],
  ["es", es],
] as const) {
  for (const reason of noAccessReasons) {
    test(`shows ${reason} without naming anyone and lets them sign out in ${locale}`, async ({
      page,
      api,
    }) => {
      api.signedIn = false;
      api.override("GET", "/auth/sign_in", {
        status: 302,
        headers: { Location: `/?sign_in=${reason}` },
      });
      await page.addInitScript(
        (language) => localStorage.setItem("comal.locale", language),
        locale,
      );
      await page.goto("/");
      const signInButton = page.getByRole("button", { name: messages.auth.sign_in, exact: true });
      await signInButton.click();
      await expect(page).toHaveURL(`/?sign_in=${reason}`);

      await expect(
        page.getByRole("heading", { name: messages.auth[`${reason}_title`], exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(messages.auth[`${reason}_message`], { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(messages.auth.place_card_you, { exact: true })).toBeVisible();
      await expect(page.getByText(messages.auth.place_card_status, { exact: true })).toBeVisible();
      const accessibleMain = await page.getByRole("main").ariaSnapshot();
      expect(accessibleMain).not.toContain("@");
      expect(accessibleMain).not.toContain(messages.auth.place_card_status);
      await expect(page.getByRole("button")).toHaveCount(1);
      await expect(page.getByRole("navigation")).toHaveCount(0);
      await expect(page.getByRole("group", { name: messages.app_header.language })).toHaveCount(0);
      await expect(page.getByRole("link")).toHaveCount(0);
      expect(paths(api)).toEqual(["/me", "/auth/sign_in", "/me"]);

      const logout = page.waitForRequest((request) => request.url().includes("/v2/logout"));
      await page.getByRole("button", { name: messages.auth.sign_out, exact: true }).click();
      await logout;
      await expect(signInButton).toBeVisible();
      await expect(page).toHaveURL("/");
      await expect(
        page.getByRole("heading", { name: messages.auth.welcome_title, exact: true }),
      ).toBeVisible();
    });

    test(
      `the place card for ${reason} fits the viewport in ${locale}`,
      { tag: "@responsive" },
      async ({ page, api }) => {
        api.signedIn = false;
        const { width, height } = page.viewportSize()!;
        await page.addInitScript(
          (language) => localStorage.setItem("comal.locale", language),
          locale,
        );
        await page.goto(`/?sign_in=${reason}`);
        const pageHeading = page.getByRole("heading", {
          level: 1,
          name: messages.auth[`${reason}_title`],
        });
        const message = page.getByText(messages.auth[`${reason}_message`], { exact: true });
        const signOut = page.getByRole("button", { name: messages.auth.sign_out, exact: true });
        const card = page.getByTestId("place-card");
        await expect(pageHeading).toBeInViewport({ ratio: 1 });
        await expect(message).toBeInViewport({ ratio: 1 });
        await expect(signOut).toBeInViewport({ ratio: 1 });
        await expect(card).toBeInViewport({ ratio: 1 });

        const mainBounds = (await page.getByRole("main").boundingBox())!;
        const cardBounds = (await card.boundingBox())!;
        const buttonBounds = (await signOut.boundingBox())!;
        const headingBounds = (await pageHeading.boundingBox())!;
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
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
          await expect(message).toBeInViewport({ ratio: 1 });
          await expect(signOut).toBeInViewport({ ratio: 1 });
        }
      },
    );
  }
}

for (const { reply, message } of [
  {
    reply: { status: 503, body: { error: { code: "database_busy" } } },
    message: en.errors.database_busy,
  },
  { reply: serverError, message: en.errors.unknown },
]) {
  test(`lets a member retry a ${reply.status} while checking their account`, async ({
    page,
    api,
  }) => {
    const failure = api.override("GET", "/me", reply);
    await page.goto("/");
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(signIn(page)).toHaveCount(0);
    expect(paths(api)).toEqual(["/me"]);
    failure.stop();
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(today(page)).toBeVisible();
    expect(api.calls("GET", "/me")).toHaveLength(2);
  });
}

test("offers a retry, not sign-in, when the account check cannot reach Comal", async ({
  page,
  api,
}) => {
  api.unavailable = true;
  await page.goto("/");
  await expect(page.getByText(en.errors.network, { exact: true })).toBeVisible();
  await expect(signIn(page)).toHaveCount(0);
  api.unavailable = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(today(page)).toBeVisible();
});

test("disables sign-in offline and restores it when the connection returns", async ({
  page,
  context,
  api,
}) => {
  api.signedIn = false;
  await page.goto("/");
  await expect(signIn(page)).toBeEnabled();
  await expect(page.getByRole("status")).toBeEmpty();

  await context.setOffline(true);
  await expect(page.getByRole("status")).toHaveText(en.auth.offline);
  await expect(signIn(page)).toBeDisabled();

  await page.getByRole("button", { name: "Español" }).click();
  const button = page.getByRole("button", { name: es.auth.sign_in, exact: true });
  await expect(page.getByRole("status")).toHaveText(es.auth.offline);
  await expect(button).toBeDisabled();

  await context.setOffline(false);
  await expect(page.getByRole("status")).toBeEmpty();
  await expect(button).toBeEnabled();
});

test("signs in and out when storage access is blocked", async ({ page, api }) => {
  api.signedIn = false;
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage is blocked", "SecurityError");
      },
    });
  });
  await page.goto("/");
  const title = page.getByRole("heading", { name: en.auth.welcome_title, exact: true });
  await expect(title).toBeVisible();
  await signIn(page).click();
  await expect(today(page)).toBeVisible();
  await signOutFromMenu(page);
  await expect(title).toBeVisible();
});

test("switches the signed-out screen's language and remembers it", async ({ page, api }) => {
  api.signedIn = false;
  await page.goto("/");
  const spanish = page.getByRole("button", { name: "Español" });
  await expect(page.getByRole("group", { name: "Language" })).toBeVisible();
  await expect(spanish).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText(en.auth.welcome_support, { exact: true })).toBeVisible();
  await spanish.press("Space");
  await expect(spanish).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(es.auth.welcome_support, { exact: true })).toBeVisible();

  await page.reload();
  await expect(spanish).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { level: 1, name: es.auth.welcome_title, exact: true }),
  ).toBeVisible();
});

for (const { locale, messages, photo } of [
  { locale: "es", messages: es, photo: "loads" },
  { locale: "en", messages: en, photo: "fails" },
]) {
  test(
    `the signed-out screen fits in ${locale} with an error when the photo ${photo}`,
    { tag: "@responsive" },
    async ({ page, api }) => {
      api.signedIn = false;
      await page.addInitScript(
        (language) => localStorage.setItem("comal.locale", language),
        locale,
      );
      if (photo === "fails") await page.route("**/images/*.webp", (route) => route.abort());
      const photos: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/images/")) photos.push(pathname);
      });
      await page.goto("/?sign_in=failed");

      const projectViewport = page.viewportSize()!;
      const viewports = [projectViewport];
      // Small phones, upright and held sideways.
      if (projectViewport.width === 320) {
        viewports.push(
          { width: 320, height: 568 },
          { width: 375, height: 667 },
          { width: 844, height: 390 },
        );
      }
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        const button = page.getByRole("button", { name: messages.auth.retry, exact: true });
        for (const content of [
          page.getByText("comal", { exact: true }),
          page.getByRole("heading", { level: 1, name: messages.auth.welcome_title }),
          page.getByText(messages.auth.welcome_support, { exact: true }),
          page.getByRole("alert"),
          button,
          page.getByRole("button", { name: "English" }),
          page.getByRole("button", { name: "Español" }),
        ]) {
          await expect(content).toBeInViewport({ ratio: 1 });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
          viewport.width,
        );
        if (photo === "loads") {
          const crop = viewport.width >= 901 || viewport.height <= 500 ? "wide" : "portrait";
          await expect
            .poll(() =>
              page
                .locator("main img")
                .evaluate(
                  (img: HTMLImageElement, file) =>
                    img.naturalWidth > 0 && img.currentSrc.endsWith(file),
                  `/landing-${crop}.webp`,
                ),
            )
            .toBe(true);
        }

        const bounds = (await button.boundingBox())!;
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        for (const name of ["Español", "English"]) {
          const target = (await page.getByRole("button", { name }).boundingBox())!;
          expect(target.width).toBeGreaterThanOrEqual(44);
          expect(target.height).toBeGreaterThanOrEqual(44);
        }
        if (viewport.width >= 901 || viewport.height <= 500) {
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width / 2);
          const wordX = await page.getByRole("button", { name: "Español" }).evaluate((option) => {
            const word = document.createRange();
            word.selectNodeContents(option);
            return word.getBoundingClientRect().x;
          });
          const titleX = (await page.getByRole("heading", { level: 1 }).boundingBox())!.x;
          expect(Math.abs(wordX - titleX)).toBeLessThanOrEqual(1);
        } else {
          expect(bounds.y).toBeGreaterThan(viewport.height * 0.7);
        }
      }

      // Only the crop for the first viewport was downloaded before any resize.
      const crop = projectViewport.width >= 901 ? "wide" : "portrait";
      expect(photos[0]).toBe(`/images/landing-${crop}.webp`);
      if (viewports.length === 1) expect(photos).toHaveLength(1);
    },
  );
}

test("a 401 during a read closes the session and signing in returns to the page", async ({
  page,
  api,
}) => {
  await page.goto("/");
  await expect(today(page)).toBeVisible();
  expect(await cachedQueries(page)).toBeGreaterThan(0);

  const hold = api.hold("GET", "/settings");
  await navigateTo(page, "Household");
  await hold.reached;
  api.signedIn = false;
  hold.release();
  await expectSessionClosed(page, api);
  await expect(page).toHaveURL("/settings");
  expect(api.calls("GET", "/settings")).toHaveLength(1);

  await signIn(page).click();
  await expect(page.getByRole("button", { name: "Cook for one more person" })).toBeVisible();
  await expect(page).toHaveURL("/settings");
});

test("a 401 during a save discards the draft and clears the cache", async ({ page, api }) => {
  const path = `/meals/${meal.id}`;
  await page.goto(`${path}/edit`);
  const editor = editorScreen(page);
  await editor.getByLabel("Meal name", { exact: true }).fill("Unsaved recipe");
  expect(await cachedQueries(page)).toBeGreaterThan(0);

  api.override("PUT", path, unauthenticated.response);
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expectSessionClosed(page, api);
  expect(api.calls("PUT", path)).toHaveLength(1);

  await signIn(page).click();
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveValue(meal.name);
});

for (const trigger of ["ticket request", "checklist read"] as const) {
  test(`a 401 during a ${trigger} ends the session and shopping sync`, async ({ page, api }) => {
    await page.clock.install();
    api.shoppingLists[menuId] = startedList();
    await openConnectedShoppingList(page, api);
    const reads = api.calls("GET", listPath).length;

    api.signedIn = false;
    const ticket = trigger === "ticket request";
    if (ticket) {
      await api.cable.disconnect("remote");
      await page.clock.fastForward(1000);
    } else {
      await advanceShoppingListPoll(page);
    }
    await expectSessionClosed(page, api);
    expect(api.calls("GET", listPath)).toHaveLength(reads + (ticket ? 0 : 1));
    expect(api.calls("POST", ticketPath)).toHaveLength(ticket ? 2 : 1);
    await expect.poll(() => api.cable.subscriptions()).toEqual([]);

    const requests = api.requests.length;
    await page.clock.fastForward(60_000);
    expect(api.requests).toHaveLength(requests);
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

  await signOutFromMenu(page);
  await expect(signIn(page)).toBeVisible();
  await expect(signIn(other)).toBeVisible();
  await expect.poll(() => api.cable.subscriptions()).toEqual([]);
  expect(api.calls("DELETE", "/auth/session")).toHaveLength(1);

  await other.clock.fastForward(60_000);
  expect(api.calls("POST", ticketPath)).toHaveLength(2);
  expect(api.cable.tickets()).toEqual([expect.any(String), expect.any(String)]);
  expect(new Set(api.cable.tickets()).size).toBe(2);
});

test("signing out from no access also signs out the other tab", async ({ page, context, api }) => {
  // This tab was opened while the session held; it has not asked for anything since.
  const other = await context.newPage();
  await other.goto("/meals/new");
  const name = editorScreen(other).getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(other)).toBeGreaterThan(0);

  api.signedIn = false;
  await page.goto("/?sign_in=no_account");
  const signOut = page.getByRole("button", { name: "Sign out", exact: true });
  const ending = api.hold("DELETE", "/auth/session");
  await signOut.click();
  await ending.reached;
  await expect(signOut).toBeDisabled();
  await expect(signOut).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("status")).toHaveText(en.auth.signing_out);
  await expect(name).toHaveValue("Unsaved recipe");
  const logout = await abortSignOutPage(page);
  ending.release();
  await logout.left;
  await expect(signIn(other)).toBeVisible();
  await expect(editorScreen(other)).toHaveCount(0);
  await expect.poll(() => cachedQueries(other)).toBe(0);
  await expect(signOut).toBeVisible();
  await expect(signIn(page)).toHaveCount(0);
  await page.goto("/");
  await expect(signIn(page)).toBeVisible();
});

test("signing out clears the other tab’s data and discards its draft", async ({
  page,
  context,
  api,
}) => {
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Cook for one more person" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/meals/new");
  const name = editorScreen(other).getByLabel("Meal name", { exact: true });
  await name.fill("Unsaved recipe");
  expect(await cachedQueries(other)).toBeGreaterThan(0);

  await signOutFromMenu(page);
  await expect(signIn(page)).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(signIn(other)).toBeVisible();
  await expect(other).toHaveURL("/meals/new");
  await expect(editorScreen(other)).toHaveCount(0);
  await expect.poll(() => cachedQueries(other)).toBe(0);
  expect(api.calls("DELETE", "/auth/session")).toHaveLength(1);

  await signIn(other).click();
  await expect(name).toHaveValue("");
});

test("shows that it is signing out until the browser leaves, and no landing", async ({
  page,
  context,
  api,
}) => {
  const photos: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/images/landing-")) photos.push(request.url());
  });
  await page.goto("/");
  await expect(today(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await expect(today(other)).toBeVisible();

  const ending = api.hold("DELETE", "/auth/session");
  const logout = await abortSignOutPage(page);
  await signOutFromMenu(page);
  await ending.reached;
  await expect(page.getByRole("button", { name: en.auth.signing_out, exact: true })).toBeDisabled();
  ending.release();
  await logout.left;

  await expect(signIn(other)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(en.auth.signing_out);
  await expect(page.getByRole("heading", { name: en.auth.welcome_title })).toHaveCount(0);
  await expect(signIn(page)).toHaveCount(0);
  expect(photos).toEqual([]);

  await page.goto("/");
  await expect(signIn(page)).toBeVisible();
});

test("returns to the landing when the browser never leaves", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-09T12:00:00") });
  await page.goto("/");
  const logout = await abortSignOutPage(page);
  await signOutFromMenu(page);
  await logout.left;
  await expect(page.getByRole("status")).toHaveText(en.auth.signing_out);

  await page.clock.fastForward(10_000);
  await expect(signIn(page)).toBeEnabled();
});

test("reports a sign-out failure in the menu and keeps the session usable", async ({
  page,
  api,
}) => {
  const failure = api.override("DELETE", "/auth/session", serverError);
  await page.goto("/");
  await signOutFromMenu(page);
  await expect(page.getByRole("alert")).toHaveText(en.auth.sign_out_failed);
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("link", { name: /My meals/i })
    .click();
  await expect(page.getByRole("link", { name: meal.name, exact: true })).toBeVisible();

  failure.stop();
  await signOutFromMenu(page);
  await expect(signIn(page)).toBeVisible();
});

test("reports sign-out failure on the no-access screen and allows another attempt", async ({
  page,
  api,
}) => {
  api.signedIn = false;
  const failure = api.override("DELETE", "/auth/session", serverError);
  await page.goto("/?sign_in=no_account");
  const signOut = page.getByRole("button", { name: en.auth.sign_out, exact: true });

  await signOut.click();
  await expect(page.getByRole("alert")).toHaveText(en.auth.sign_out_failed);
  await expect(signOut).toBeEnabled();
  await expect(page.getByRole("status")).toBeEmpty();

  failure.stop();
  await signOut.click();
  await expect(signIn(page)).toBeVisible();
});

test("a catalog load failure preserves the draft through retry", async ({ page, api }) => {
  api.override("GET", "/units", "abort", 1);
  await page.goto(`/meals/${meal.id}/edit`);
  const editor = editorScreen(page);
  const name = editor.getByLabel("Meal name", { exact: true });
  const save = editor.getByRole("button", { name: "Save meal", exact: true });
  const retry = editor.getByRole("button", { name: "Try again", exact: true });
  await name.fill("Unsaved recipe");
  await expect(save).toBeDisabled();

  api.override("GET", "/units", serverError, 1);
  await retry.click();
  await expect.poll(() => api.calls("GET", "/units")).toHaveLength(2);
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
