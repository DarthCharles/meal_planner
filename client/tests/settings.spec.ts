import type { Locator, Page } from "@playwright/test";

import type { HouseholdMember } from "@api/types";

import { expect, type MockApi, navigateTo, test } from "./fixtures/app";
import { contracts, invitation, passwordLink } from "./fixtures/data";

const invitePath = "/household/members";
const active: HouseholdMember = {
  ...invitation().member,
  id: "0193a1f2-0000-7000-8000-000000000087",
  name: "Zoe Cook",
  email: "zoe@example.test",
  status: "active",
  joined_at: "2026-12-05T12:00:00.000Z",
};
const later: HouseholdMember = {
  ...active,
  id: "0193a1f2-0000-7000-8000-000000000088",
  name: "Ana Cook",
  email: "ana@example.test",
  joined_at: "2026-12-06T12:00:00.000Z",
};
const invited = invitation().member;
const leaveLabel = "Leave and delete account";
const deleteLabel = "Delete account";

const account = (page: Page) => page.getByRole("region", { name: "Your account" });
const memberList = (page: Page) => page.getByRole("list", { name: "Members" });
const row = (page: Page, name: string) =>
  memberList(page).getByRole("listitem").filter({ hasText: name });
const dialog = (page: Page) => page.getByRole("dialog");
const increase = (page: Page) => page.getByRole("button", { name: "Cook for one more person" });
const decrease = (page: Page) => page.getByRole("button", { name: "Cook for one fewer person" });
const bodies = (api: MockApi, method: string, path: string) =>
  api.calls(method, path).map(({ body }) => body);

function useMemberAccount(api: MockApi) {
  api.household.members.push({ ...active });
  api.me.household.role = "member";
  api.me.user = { ...api.me.user, name: active.name, email: active.email };
}

async function fillInvite(page: Page, name: string, email: string) {
  await page.getByRole("button", { name: "Add a member" }).click();
  await dialog(page).getByLabel("Name", { exact: true }).fill(name);
  await dialog(page).getByLabel("Email", { exact: true }).fill(email);
}

const addInvitation = (page: Page) =>
  dialog(page).getByRole("button", { name: "Add member", exact: true });
const invitationMessage = (url: string) =>
  `Open this link, choose a password, then go back to Comal and sign in: ${url}`;

async function cachedData(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/queryClient.ts";
    const { queryClient }: typeof import("../src/queryClient") = await import(path);
    return {
      queries: queryClient
        .getQueryCache()
        .getAll()
        .map(({ state }) => state.data),
      mutations: queryClient
        .getMutationCache()
        .getAll()
        .map(({ state }) => state.data),
    };
  });
}

async function confirmSignOut(page: Page, api: MockApi, count = 1) {
  const ending = api.hold("DELETE", "/auth/session");
  await dialog(page).getByRole("button", { name: deleteLabel, exact: true }).click();
  await ending.reached;
  await expect(page.getByRole("status")).toHaveText("Signing out…");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toHaveCount(0);
  expect(await cachedData(page)).toEqual({ queries: [], mutations: [] });
  const logout = page.waitForRequest((request) => request.url().includes("/v2/logout"));
  ending.release();
  await logout;
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  expect(bodies(api, "DELETE", "/me")).toEqual(Array.from({ length: count }, () => ({})));
  expect(api.signedIn).toBe(false);
}

test("shows the owner’s controls, reflects server order, and renames the household", async ({
  page,
  api,
}) => {
  api.household.members.push({ ...invited }, { ...later }, { ...active });
  await page.goto("/");
  expect(api.calls("GET", "/household")).toHaveLength(0);
  await navigateTo(page, "Household");

  await expect(memberList(page).getByRole("listitem")).toHaveText([
    /Test Cook.*cook@example.test.*You.*Owner/s,
    /Zoe Cook.*zoe@example.test.*Member.*Remove/s,
    /Ana Cook.*ana@example.test.*Member.*Remove/s,
    /Guest Cook.*guest@example.test.*Invited.*New link.*Remove/s,
    "Add a member",
  ]);
  await expect(row(page, "Test Cook").getByRole("button")).toHaveCount(0);
  await expect(row(page, "Guest Cook")).not.toContainText(/expir/i);
  await expect(account(page)).toContainText("Zoe Cook becomes owner.");

  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await edit.click();
  await expect(dialog(page)).toHaveAccessibleName("Household name");
  await dialog(page).getByLabel("Name", { exact: true }).fill("Test kitchen");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(edit).toBeFocused();
  await expect(page.getByRole("region", { name: "Details" })).toContainText("Test kitchen");
  expect(bodies(api, "PATCH", "/household")).toEqual([contracts.household.rename.request.body]);
});

test(
  "puts the rename actions side by side in the sheet's bottom bar",
  { tag: "@responsive" },
  async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const buttons = dialog(page).locator("footer").getByRole("button");
    await expect(buttons).toHaveText(["Cancel", "Save"]);
    // Read both in one pass: the sheet may still be sliding in.
    const [cancel, save] = await buttons.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON() as DOMRect),
    );
    expect(cancel.y).toBe(save.y);
    expect(cancel.right).toBeLessThanOrEqual(save.left);
  },
);

test(
  "keeps the Spanish sheet buttons inside the sheet at 320px",
  { tag: "@responsive" },
  async ({ page }) => {
    test.skip(page.viewportSize()?.width !== 320, "Checks the narrowest supported width");
    await page.addInitScript(() => localStorage.setItem("comal.locale", "es"));
    await page.goto("/settings");
    for (const [open, action] of [
      ["Añadir a un miembro", "Añadir miembro"],
      ["Salir y eliminar mi cuenta", "Eliminar cuenta"],
    ]) {
      await page.getByRole("button", { name: open, exact: true }).click();
      const footer = dialog(page).locator("footer");
      await expect(footer.getByRole("button")).toHaveText(["Cancelar", action]);
      // Positions within the bar, which hold while the sheet slides in.
      const overflow = await footer.evaluate((bar) => {
        const edge = bar.getBoundingClientRect().right;
        return [...bar.querySelectorAll("button")].map((button) =>
          Math.max(
            button.getBoundingClientRect().right - edge,
            button.scrollWidth - button.clientWidth,
          ),
        );
      });
      expect(Math.max(...overflow)).toBeLessThanOrEqual(0);
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
    }
  },
);

test("shows members no owner controls and lets them change the default count and leave", async ({
  page,
  api,
}) => {
  useMemberAccount(api);
  api.household.members.push({ ...invited });
  await page.goto("/settings");
  await expect(row(page, "Zoe Cook")).toContainText("You");
  await expect(row(page, "Test Cook")).toContainText("Owner");
  await expect(memberList(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);

  await increase(page).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  expect(bodies(api, "PATCH", "/settings")).toEqual([{ default_people_count: 2 }]);
  await expect(account(page)).toContainText(
    "To get back in, the owner will need to add you again.",
  );

  await account(page).getByRole("button", { name: leaveLabel }).click();
  await expect(dialog(page)).toContainText("The owner will need to add you again.");
  await confirmSignOut(page, api);
});

test("uses the promoted member’s new role while refreshing their account", async ({
  page,
  api,
}) => {
  useMemberAccount(api);
  await page.goto("/settings");
  await expect(row(page, active.name!)).toContainText("You");
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(account(page)).toContainText("To get back in");

  const hold = api.hold("GET", "/me");
  api.me.household.role = "owner";
  api.household.members = [{ ...active, role: "owner" }, { ...invited }];
  await page.clock.setFixedTime(await page.evaluate(() => Date.now() + 60_000));
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  try {
    await expect.poll(() => api.calls("GET", "/me")).toHaveLength(2);
    await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add a member" })).toBeVisible();
    await expect(row(page, active.name!)).toContainText("Owner");
    await expect(account(page)).toContainText("will be deleted after 30 days");
    await account(page).getByRole("button", { name: leaveLabel }).click();
    await expect(dialog(page)).toContainText("before it’s deleted in 30 days");
  } finally {
    hold.release();
  }
  expect(api.calls("GET", "/me")).toHaveLength(2);
});

test("adds once on a double activation and shares the invitation message", async ({
  page,
  api,
}) => {
  await page.addInitScript(() => {
    const shared: ShareData[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        shared.push(data);
        if (shared.length === 1) throw new DOMException("Share dismissed", "AbortError");
      },
    });
  });
  const hold = api.hold("POST", invitePath);
  await page.goto("/settings");
  await fillInvite(page, "", invited.email!);
  await dialog(page).getByLabel("Name", { exact: true }).fill(invited.name!);
  const add = addInvitation(page);
  expect(api.calls("POST", invitePath)).toHaveLength(0);

  await add.click({ clickCount: 2 });
  try {
    await expect(dialog(page).getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(bodies(api, "POST", invitePath)).toEqual([contracts.household.invite.request.body]);
  } finally {
    hold.release();
  }

  const url = invitation().set_password_url;
  await expect(dialog(page)).toHaveAccessibleName(`Send ${invited.name} the link`);
  await expect(dialog(page).getByRole("heading")).toBeFocused();
  await expect(dialog(page).getByText(invited.email!, { exact: true })).toBeVisible();
  await expect(dialog(page)).toContainText(
    "Shown once. Anyone with this link can set the password.",
  );
  await expect(dialog(page)).not.toContainText(url);
  await expect(dialog(page).getByRole("textbox")).toHaveCount(0);
  await expect(dialog(page).getByRole("button", { name: "Copy link", exact: true })).toBeVisible();
  const share = dialog(page).getByRole("button", { name: "Share link", exact: true });
  await share.click();
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
  await share.click();
  expect(await page.evaluate(() => Reflect.get(window, "shared"))).toEqual([
    { text: invitationMessage(url) },
    { text: invitationMessage(url) },
  ]);
  expect(JSON.stringify(await cachedData(page))).not.toContain(url);

  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(row(page, invited.name!)).toContainText("Invited");
  await expect(page.getByText(url)).toHaveCount(0);
  expect(bodies(api, "POST", invitePath)).toEqual([contracts.household.invite.request.body]);
  await expect(page.getByRole("button", { name: "Add a member" })).toBeFocused();
});

test("copies the initial and renewed links when Share is unavailable", async ({ page, api }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => Object.assign(window, { copiedText: value }) },
    });
  });
  await page.goto("/settings");
  await fillInvite(page, invited.name!, invited.email!);
  await addInvitation(page).click();

  async function copyLink(url: string) {
    await expect(dialog(page)).toHaveAccessibleName(`Send ${invited.name} the link`);
    await expect(dialog(page)).not.toContainText(url);
    await expect(dialog(page).getByRole("button", { name: "Share link", exact: true })).toHaveCount(
      0,
    );
    await dialog(page).getByRole("button", { name: "Copy link", exact: true }).click();
    await expect(dialog(page).getByRole("status")).toHaveText("Copied.");
    expect(await page.evaluate(() => Reflect.get(window, "copiedText"))).toBe(
      invitationMessage(url),
    );
    expect(JSON.stringify(await cachedData(page))).not.toContain(url);
    await dialog(page).getByRole("button", { name: "Done" }).click();
    await expect(page.getByText(url, { exact: true })).toHaveCount(0);
  }
  await copyLink(invitation().set_password_url);
  const member = api.household.members.find(({ email }) => email === invited.email)!;
  const path = `${invitePath}/${member.id}/set_password_link`;
  const reads = api.calls("GET", "/household").length;
  await row(page, invited.name!)
    .getByRole("button", { name: /New link/ })
    .click();
  await expect(dialog(page)).toHaveAccessibleName(`New link for ${invited.name}?`);
  await expect(dialog(page)).toContainText("The old link stops working.");
  await dialog(page).getByRole("button", { name: "Make link", exact: true }).click();
  await copyLink(passwordLink().set_password_url);
  expect(bodies(api, "POST", path)).toEqual([{}]);
  expect(api.calls("GET", "/household").length).toBeGreaterThan(reads);
});

test("reveals the full selectable message only when clipboard access fails", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    });
  });
  await page.goto("/settings");
  await fillInvite(page, invited.name!, invited.email!);
  await addInvitation(page).click();
  const url = invitation().set_password_url;
  const message = dialog(page).getByRole("textbox", { name: "Invitation message" });
  await expect(message).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("Copy the message below.");
  await expect(message).toHaveValue(invitationMessage(url));
  await expect(message).not.toBeEditable();
  await message.focus();
  expect(
    await message.evaluate(
      (element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart,
    ),
  ).toBe(invitationMessage(url).length);
  expect(JSON.stringify(await cachedData(page))).not.toContain(url);
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(message).toHaveCount(0);
});

test("explains that an invited member joined and refreshes the row", async ({ page, api }) => {
  api.household.members.push({ ...invited });
  await page.goto("/settings");
  await row(page, invited.name!)
    .getByRole("button", { name: /New link/ })
    .click();
  api.household.members[1].status = "active";
  api.household.members[1].joined_at = "2026-12-07T12:00:00.000Z";
  await expect(dialog(page)).toHaveAccessibleName(`New link for ${invited.name}?`);
  await expect(dialog(page)).toContainText("The old link stops working.");
  await dialog(page).getByRole("button", { name: "Make link", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("This person has already signed in.");
  await expect(dialog(page).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(row(page, invited.name!)).toContainText("Member");
  await expect(row(page, invited.name!).getByRole("button", { name: /New link/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a member" })).toBeFocused();
  expect(bodies(api, "POST", `${invitePath}/${invited.id}/set_password_link`)).toEqual([{}]);
});

test("puts email_taken on the email field and keeps the invitation draft", async ({
  page,
  api,
}) => {
  await page.goto("/settings");
  await fillInvite(page, "Another Cook", api.me.user.email!);
  await addInvitation(page).click();
  const email = dialog(page).getByLabel("Email", { exact: true });
  await expect(email).toHaveAccessibleDescription("This email already has a login.");
  await expect(email).toBeFocused();
  await expect(dialog(page).getByLabel("Name", { exact: true })).toHaveValue("Another Cook");
  expect(bodies(api, "POST", invitePath)).toEqual([
    { name: "Another Cook", email: api.me.user.email },
  ]);
});

test("puts the API’s 422 messages on both invitation fields", async ({ page, api }) => {
  const name = "A".repeat(301);
  const email = `${"a".repeat(250)}@example.test`;
  await page.goto("/settings");
  await fillInvite(page, name, email);
  await addInvitation(page).click();
  await expect(dialog(page).getByLabel("Name", { exact: true })).toHaveAccessibleDescription(/300/);
  await expect(dialog(page).getByLabel("Email", { exact: true })).toHaveAccessibleDescription(
    /254/,
  );
  expect(bodies(api, "POST", invitePath)).toEqual([{ name, email }]);
});

test("retries an unavailable invitation with the same email and name", async ({ page, api }) => {
  api.override("POST", invitePath, contracts.household.accountServiceUnavailable.response, 1);
  await page.goto("/settings");
  await fillInvite(page, invited.name!, invited.email!);
  await addInvitation(page).click();
  await expect(dialog(page).getByRole("alert")).toContainText(
    "The account service is unavailable.",
  );
  await expect(dialog(page).getByLabel("Email", { exact: true })).toHaveValue(invited.email!);
  await addInvitation(page).click();
  await expect(dialog(page)).toHaveAccessibleName(`Send ${invited.name} the link`);
  expect(bodies(api, "POST", invitePath)).toEqual([
    contracts.household.invite.request.body,
    contracts.household.invite.request.body,
  ]);
});

test("confirms removal by email when there is no name, allows retry, and restores focus after removal", async ({
  page,
  api,
}) => {
  api.household.members.push({ ...active, name: null });
  const path = `${invitePath}/${active.id}`;
  api.override("DELETE", path, contracts.household.accountServiceUnavailable.response, 1);
  await page.goto("/settings");
  const remove = page.getByRole("button", { name: `Remove ${active.email}`, exact: true });
  await remove.focus();
  await remove.press("Enter");
  await expect(dialog(page)).toHaveAccessibleName(`Remove ${active.email}?`);
  await expect(dialog(page)).toContainText("This deletes their Comal login.");
  expect(bodies(api, "DELETE", path)).toEqual([]);

  await dialog(page).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toContainText(
    "The account service is unavailable.",
  );
  await dialog(page).getByRole("button", { name: "Remove", exact: true }).press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await expect(row(page, active.email!)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a member" })).toBeFocused();
  expect(bodies(api, "DELETE", path)).toEqual([{}, {}]);
});

test("refreshes the household when a removal target is already gone", async ({ page, api }) => {
  api.household.members.push({ ...active });
  await page.goto("/settings");
  await page.getByRole("button", { name: `Remove ${active.name}`, exact: true }).click();
  api.household.members.pop();
  await dialog(page).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText(
    "This person is no longer in the household.",
  );
  await expect(dialog(page).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(row(page, active.name!)).toHaveCount(0);
  expect(bodies(api, "DELETE", `${invitePath}/${active.id}`)).toEqual([{}]);
});

test("names the earliest active successor when the owner leaves and signs out", async ({
  page,
  api,
  context,
}) => {
  api.household.members.push({ ...invited }, { ...later }, { ...active });
  await page.goto("/settings");
  const other = await context.newPage();
  await other.goto("/meals/new");
  const draft = other.getByLabel("Meal name", { exact: true });
  await draft.fill("Unsaved recipe");
  await account(page).getByRole("button", { name: leaveLabel }).click();
  await expect(dialog(page)).toContainText("Zoe Cook becomes owner.");
  expect(api.calls("DELETE", "/me")).toHaveLength(0);
  await confirmSignOut(page, api);
  expect(api.household.members.find(({ role }) => role === "owner")?.id).toBe(active.id);
  await expect(other.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(draft).toHaveCount(0);
  await expect.poll(() => cachedData(other)).toEqual({ queries: [], mutations: [] });
});

test("explains only-active-member deletion, including invitees, and a safe retry", async ({
  page,
  api,
}) => {
  api.household.members.push({ ...invited });
  api.override("DELETE", "/me", contracts.household.accountServiceUnavailable.response, 1);
  await page.goto("/settings");
  await expect(account(page)).toContainText(
    "Your household and all its recipes, menus, and shopping lists will be deleted after 30 days.",
  );
  await expect(account(page)).toContainText(
    "The operator can restore them until then. Any invited members are removed.",
  );
  await account(page).getByRole("button", { name: leaveLabel }).click();
  await expect(dialog(page)).toHaveAccessibleName("Leave and delete your account?");
  await expect(dialog(page)).toContainText(
    "The operator can restore your household before it’s deleted in 30 days, and any invitees will be removed.",
  );
  await dialog(page).getByRole("button", { name: deleteLabel }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("It’s safe to try again.");
  await confirmSignOut(page, api, 2);
  expect(api.household.members).toEqual([]);
});

test("account deletion still ends at sign-in when signing out fails", async ({
  page,
  context,
  api,
}) => {
  api.override("DELETE", "/auth/session", { status: 500 });
  await page.goto("/settings");
  const other = await context.newPage();
  await other.goto("/meals");
  await expect(other.getByRole("button", { name: "Menu", exact: true })).toBeVisible();

  await account(page).getByRole("button", { name: leaveLabel }).click();
  await dialog(page).getByRole("button", { name: deleteLabel, exact: true }).click();

  for (const tab of [page, other]) {
    await expect(tab.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    expect(await cachedData(tab)).toEqual({ queries: [], mutations: [] });
  }
});

test("debounces rapid taps, announces the count, and saves the final value", async ({
  page,
  api,
}) => {
  const hold = api.hold("PATCH", "/settings");
  await page.goto("/settings");
  await expect(decrease(page)).toBeDisabled();
  await increase(page).click({ clickCount: 3 });
  await expect(
    page.locator("[aria-live=polite]").getByText("4 people", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Saving…", { exact: true })).toBeVisible();
  await hold.reached;
  expect(bodies(api, "PATCH", "/settings")).toEqual([{ default_people_count: 4 }]);
  hold.release();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  expect(api.settings.default_people_count).toBe(4);
  expect(api.calls("PATCH", "/settings")).toHaveLength(1);
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
});

test("saves the pending people count when leaving the screen immediately", async ({
  page,
  api,
}) => {
  await page.goto("/settings");
  const home = await page.getByRole("link", { name: "Comal home" }).elementHandle();
  await increase(page).evaluate((stepper, homeLink) => {
    (stepper as HTMLButtonElement).click();
    (homeLink as HTMLAnchorElement).click();
  }, home);

  await expect(page).toHaveURL("/");
  await expect.poll(() => api.settings.default_people_count).toBe(2);
  expect(bodies(api, "PATCH", "/settings")).toEqual([{ default_people_count: 2 }]);
});

test("rolls back a rejected count and respects the upper bound", async ({ page, api }) => {
  api.settings.default_people_count = 100;
  api.override(
    "PATCH",
    "/settings",
    {
      status: 422,
      body: {
        error: {
          code: "validation_failed",
          fields: { default_people_count: [{ code: "not_an_integer" }] },
        },
      },
    },
    1,
  );
  await page.goto("/settings");
  await expect(increase(page)).toBeDisabled();
  await decrease(page).click();
  await expect(page.getByText("99 people", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("Enter a whole number.");
  await expect(page.getByText("100 people", { exact: true })).toBeVisible();
  await expect(increase(page)).toBeDisabled();
  expect(bodies(api, "PATCH", "/settings")).toEqual([{ default_people_count: 99 }]);
});

test("shows household and settings loading and offers a retry for each", async ({ page, api }) => {
  const hold = api.hold("GET", "/household");
  const failure = api.override("GET", "/household", "abort");
  await page.goto("/settings");
  await hold.reached;
  await expect(page.getByText("Loading household…")).toBeVisible();
  hold.release();
  await expect(page.getByRole("alert")).toHaveText("Could not connect. Please try again.");
  failure.stop();
  const settingsFailure = api.override("GET", "/settings", "abort");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("region", { name: "Details" }).getByRole("alert")).toBeVisible();
  settingsFailure.stop();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("1 person", { exact: true })).toBeVisible();
});

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error("Expected a visible layout element");
  return bounds;
}

test(
  "ignores a second tap while adding and stacks the link actions at 320px",
  { tag: "@responsive" },
  async ({ page, api, hasTouch }, testInfo) => {
    test.skip(!hasTouch || page.viewportSize()?.width !== 320, "Checks the 320px touch drawer");
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: async () => {} });
    });
    const hold = api.hold("POST", invitePath);
    const name = "Diego";
    const email = `${"a".repeat(100)}@example.test`;
    await page.goto("/settings");
    await fillInvite(page, name, email);
    const add = addInvitation(page);
    await add.tap({ trial: true });
    const { x, y, width, height } = await box(add);
    await page.touchscreen.tap(x + width / 2, y + height / 2);
    try {
      await expect(dialog(page).getByRole("button", { name: "Saving…" })).toBeDisabled();
      await page.touchscreen.tap(x + width / 2, y + height / 2);
      expect(bodies(api, "POST", invitePath)).toEqual([{ name, email }]);
    } finally {
      hold.release();
    }
    await expect(dialog(page)).toHaveAccessibleName("Send Diego the link");
    const share = dialog(page).getByRole("button", { name: "Share link" });
    const copy = dialog(page).getByRole("button", { name: "Copy link" });
    const done = dialog(page).getByRole("button", { name: "Done" });
    await share.tap({ trial: true });
    const [first, second, last] = await Promise.all([box(copy), box(share), box(done)]);
    expect(first.y + first.height).toBeLessThan(second.y);
    expect(second.y + second.height).toBeLessThan(last.y);
    expect(first.width).toBe(second.width);
    expect(second.width).toBe(last.width);
    await testInfo.attach("Household link sheet at 320px", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  },
);

test(
  "shows the Leave action and caption in the first phone viewport",
  { tag: "@responsive" },
  async ({ page, api }, testInfo) => {
    test.skip(page.viewportSize()?.width !== 390, "Checks the approved 390px phone composition");
    api.household.members.push({ ...active }, { ...invited });
    api.settings.default_people_count = 4;
    await page.goto("/settings");
    const view = page.viewportSize()!;
    const leave = account(page).getByRole("button", { name: leaveLabel });
    const caption = account(page).getByText("Zoe Cook becomes owner.");
    await expect(caption).toBeAttached();
    for (const element of [leave, caption]) {
      const bounds = await box(element);
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(view.height);
    }
    await testInfo.attach("Household first phone viewport", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  },
);

test(
  "wraps long household content and keeps badges and actions in bounds",
  { tag: "@responsive" },
  async ({ page, api }, testInfo) => {
    const name = "LongMemberName".repeat(16);
    const email = `${"long-address".repeat(10)}@example.test`;
    api.household.members.push({ ...active }, { ...invited, name, email });
    api.settings.default_people_count = 4;
    await page.goto("/settings");
    const members = memberList(page);
    await expect(members.getByText(email, { exact: true })).toBeVisible();
    const guest = row(page, name);
    const bounds = await box(guest);
    for (const child of [
      guest.getByText(name, { exact: true }),
      guest.getByText(email, { exact: true }),
      guest.getByText("Invited", { exact: true }),
      guest.getByRole("button", { name: /New link/ }),
      guest.getByRole("button", { name: /Remove/ }),
    ]) {
      const item = await box(child);
      expect(item.x).toBeGreaterThanOrEqual(bounds.x);
      expect(item.x + item.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      expect(await child.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        Math.ceil(item.width),
      );
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    await testInfo.attach("Household layout", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    await page.evaluate(() => {
      document.documentElement.dataset.colorScheme = "dark";
    });
    await testInfo.attach("Household account in dark theme", {
      body: await account(page).screenshot(),
      contentType: "image/png",
    });
  },
);
