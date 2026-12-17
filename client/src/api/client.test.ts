import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const unauthorized = () => Response.json({ error: { code: "unauthenticated" } }, { status: 401 });
const forbidden = (code: string) => Response.json({ error: { code } }, { status: 403 });
const ok = () => Response.json({ data: [] });

describe("API authentication", () => {
  let transport: typeof import(".");

  beforeEach(async () => {
    vi.resetModules();
    transport = await import(".");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["account_required", "owner_required"])(
    "keeps %s out of the authentication error path",
    (code) => {
      expect(transport.isAuthenticationError(new transport.ApiError(403, code))).toBe(false);
    },
  );

  it("blocks the session once for concurrent account denials without renewing or replaying", async () => {
    const getter = vi.fn().mockResolvedValue("token");
    const fetch = vi.fn(async () => forbidden("account_required"));
    const listener = vi.fn();
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);
    const unsubscribe = transport.subscribeToSessionBlock(listener);

    await Promise.all([
      expect(transport.accountApi.getMe()).rejects.toMatchObject({
        status: 403,
        code: "account_required",
      }),
      expect(transport.menusApi.createMenu("2026-12-14")).rejects.toMatchObject({
        status: 403,
        code: "account_required",
      }),
    ]);
    expect(transport.getSessionBlock()).toBe("account");
    transport.registerAccessTokenGetter(vi.fn().mockResolvedValue("other-token"));
    await expect(transport.catalogsApi.getUnits()).rejects.toBeInstanceOf(
      transport.AccessTokenError,
    );
    expect(getter.mock.calls).toEqual([[], []]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("blocks the session when a replay returns account_required", async () => {
    const getter = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(forbidden("account_required"));
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);

    await expect(transport.accountApi.getMe()).rejects.toMatchObject({
      status: 403,
      code: "account_required",
    });
    expect(transport.getSessionBlock()).toBe("account");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("blocks the replacement session when an older request returns account_required", async () => {
    let finishRequest!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => {
      finishRequest = resolve;
    });
    const fetch = vi.fn().mockReturnValue(response);
    const listener = vi.fn();
    transport.registerAccessTokenGetter(vi.fn().mockResolvedValue("old"));
    vi.stubGlobal("fetch", fetch);
    const unsubscribe = transport.subscribeToSessionBlock(listener);

    const pending = transport.accountApi.getMe();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const replacement = vi.fn().mockResolvedValue("new");
    transport.registerAccessTokenGetter(replacement);
    finishRequest(forbidden("account_required"));

    await expect(pending).rejects.toMatchObject({ status: 403, code: "account_required" });
    expect(transport.getSessionBlock()).toBe("account");
    await expect(transport.catalogsApi.getUnits()).rejects.toBeInstanceOf(
      transport.AccessTokenError,
    );
    expect(replacement).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("keeps the session open for other forbidden responses", async () => {
    transport.registerAccessTokenGetter(vi.fn().mockResolvedValue("token"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => forbidden("owner_required")),
    );

    await expect(transport.accountApi.getMe()).rejects.toMatchObject({
      status: 403,
      code: "owner_required",
    });
    expect(transport.getSessionBlock()).toBeUndefined();
  });

  it("replays a conditional read once with the renewed token and original ETag", async () => {
    const getter = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
    const fetch = vi
      .fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(new Response(null, { status: 304 }));
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);

    await expect(
      transport.shoppingListApi.getShoppingList("menu", { version: 3, stale: false }),
    ).resolves.toEqual({ notModified: true });
    expect(getter.mock.calls).toEqual([[], [{ cacheMode: "off" }]]);
    expect(
      fetch.mock.calls.map(([, init]) => {
        const headers = new Headers(init.headers);
        return [headers.get("Authorization"), headers.get("If-None-Match")];
      }),
    ).toEqual([
      ["Bearer old", '"3"'],
      ["Bearer new", '"3"'],
    ]);
  });

  it.each([
    ["POST", () => transport.menusApi.createMenu("2026-12-14")],
    ["PATCH", () => transport.menusApi.updateMenuPeople("menu", 3)],
    [
      "PUT",
      () =>
        transport.mealsApi.updateMeal("meal", {
          name: "Soup",
          servings: 2,
          instructions: null,
          recipe_url: null,
          meal_types: ["lunch"],
          preferred_days: [],
          ingredients: [],
        }),
    ],
    ["DELETE", () => transport.ingredientsApi.deleteIngredient("ingredient")],
  ] as const)("renews and returns the original 401 for %s", async (method, write) => {
    const getter = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
    const fetch = vi.fn().mockResolvedValueOnce(unauthorized());
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);

    await expect(write()).rejects.toMatchObject({ status: 401, code: "unauthenticated" });
    expect(getter.mock.calls).toEqual([[], [{ cacheMode: "off" }]]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method }));
  });

  it("uses the replacement token when an older 401 arrives after renewal", async () => {
    let releaseLateResponse!: (response: Response) => void;
    const late = new Promise<Response>((resolve) => {
      releaseLateResponse = resolve;
    });
    const getter = vi.fn(async (options?: { cacheMode: "off" }) => (options ? "new" : "old"));
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      if (new Headers(init.headers).get("Authorization") === "Bearer new") return ok();
      return url.endsWith("/units") ? late : unauthorized();
    });
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);

    const olderRead = transport.catalogsApi.getUnits();
    await expect(transport.catalogsApi.getMealTypes()).resolves.toEqual([]);
    releaseLateResponse(unauthorized());
    await expect(olderRead).resolves.toEqual([]);
    expect(getter.mock.calls.filter(([options]) => options)).toEqual([[{ cacheMode: "off" }]]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    [
      "uses the renewed token on the first send when the SDK returns the rejected token",
      "old",
      "renewed",
    ],
    ["keeps a fresh silent-lookup token after a forced renewal", "fresh", "fresh"],
  ])("%s", async (_title, lookupToken, expectedToken) => {
    let finishLookup!: (token: string) => void;
    const heldLookup = new Promise<string>((resolve) => {
      finishLookup = resolve;
    });
    const getter = vi
      .fn()
      .mockReturnValueOnce(heldLookup)
      .mockResolvedValueOnce("old")
      .mockResolvedValueOnce("renewed");
    const fetch = vi
      .fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(ok());
    transport.registerAccessTokenGetter(getter);
    vi.stubGlobal("fetch", fetch);

    const heldRead = transport.catalogsApi.getUnits();
    await expect(transport.catalogsApi.getMealTypes()).resolves.toEqual([]);
    finishLookup(lookupToken);
    await expect(heldRead).resolves.toEqual([]);

    const unitsRequests = fetch.mock.calls.filter(([url]) => url.endsWith("/units"));
    expect(unitsRequests.map(([, init]) => new Headers(init.headers).get("Authorization"))).toEqual(
      [`Bearer ${expectedToken}`],
    );
    expect(getter.mock.calls).toEqual([[], [], [{ cacheMode: "off" }]]);
  });

  it.each(["login_required", "consent_required", "interaction_required"])(
    "blocks a replay when Auth0 reports %s during renewal",
    async (error) => {
      const getter = vi.fn().mockResolvedValueOnce("old").mockRejectedValueOnce({ error });
      const fetch = vi.fn(async () => unauthorized());
      transport.registerAccessTokenGetter(getter);
      vi.stubGlobal("fetch", fetch);

      await expect(transport.catalogsApi.getUnits()).rejects.toBeInstanceOf(
        transport.AccessTokenError,
      );
      expect(transport.getSessionBlock()).toBe("sign-in");
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("requires sign-in after a second 401, then blocks subsequent requests", async () => {
    transport.registerAccessTokenGetter(vi.fn().mockResolvedValue("token"));
    const fetch = vi.fn(async () => unauthorized());
    vi.stubGlobal("fetch", fetch);
    const listener = vi.fn();
    const unsubscribe = transport.subscribeToSessionBlock(listener);

    await expect(transport.catalogsApi.getUnits()).rejects.toMatchObject({ status: 401 });
    expect(transport.getSessionBlock()).toBe("sign-in");
    await expect(transport.catalogsApi.getMealTypes()).rejects.toBeInstanceOf(
      transport.AccessTokenError,
    );
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});
