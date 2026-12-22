import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const unauthorized = () => Response.json({ error: { code: "unauthenticated" } }, { status: 401 });
const ok = (data: unknown = []) => Response.json({ data });

describe("API session", () => {
  let api: typeof import(".");
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

  beforeEach(async () => {
    vi.resetModules();
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
    api = await import(".");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends requests to the API's path on Comal's origin", async () => {
    fetch.mockResolvedValue(ok());
    await api.catalogsApi.getUnits();
    expect(fetch).toHaveBeenCalledWith("/api/units", expect.anything());
    expect(api.isSessionClosed()).toBe(false);
  });

  it("closes the session once for concurrent 401s, without repeating either request", async () => {
    fetch.mockImplementation(async () => unauthorized());
    const listener = vi.fn();
    api.subscribeToSession(listener);

    await Promise.all([
      expect(api.accountApi.getMe()).rejects.toMatchObject({ status: 401 }),
      expect(api.menusApi.createMenu("2026-12-14")).rejects.toMatchObject({ status: 401 }),
    ]);
    expect(api.isSessionClosed()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    await expect(api.catalogsApi.getUnits()).rejects.toBeInstanceOf(api.SessionClosedError);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("discards a response that arrives after the session closed", async () => {
    let respond!: (response: Response) => void;
    fetch.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    const read = api.catalogsApi.getUnits();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    api.closeSession();
    respond(ok(["cup"]));
    await expect(read).rejects.toBeInstanceOf(api.SessionClosedError);
  });

  it.each([
    [403, "owner_required"],
    [403, "invalid_origin"],
    [503, "database_busy"],
  ])("keeps the session open after %i %s", async (status, code) => {
    fetch.mockResolvedValue(Response.json({ error: { code } }, { status }));
    await expect(api.accountApi.getMe()).rejects.toMatchObject({ status, code });
    expect(api.isSessionClosed()).toBe(false);
  });

  it("keeps the session open when the network fails", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.accountApi.getMe()).rejects.toBeInstanceOf(api.NetworkError);
    expect(api.isSessionClosed()).toBe(false);
  });

  it("never sends a request that its caller drops at once", async () => {
    const controller = new AbortController();
    const read = api.accountApi.getMe(controller.signal);
    controller.abort();
    await expect(read).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("signs out after the session closed", async () => {
    api.closeSession();
    fetch.mockResolvedValue(ok({ sign_out_url: "https://auth0.invalid/v2/logout" }));
    await expect(api.accountApi.signOut()).resolves.toEqual({
      sign_out_url: "https://auth0.invalid/v2/logout",
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/session",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("carries the return path and language to sign-in", () => {
    const url = new URL(
      api.accountApi.signInUrl("/meals?meal=1&from=a b#top", "es"),
      "https://app.example.test",
    );
    expect(url.pathname).toBe("/api/auth/sign_in");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      return_to: "/meals?meal=1&from=a b#top",
      locale: "es",
    });
  });
});
