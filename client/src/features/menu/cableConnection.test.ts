import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { realtimeApi } from "../../api";
import { connectShoppingList, retryDelay } from "./cableConnection";

vi.mock("../../api", () => ({
  API_URL: "https://api.example.test/api",
  realtimeApi: { issueTicket: vi.fn() },
}));

const identifier = JSON.stringify({ channel: "ShoppingListChannel", menu_id: "menu" });
const read = vi.fn();
const receive = vi.fn();
const issueTicket = vi.mocked(realtimeApi.issueTicket);
const ticket = (value: string) => ({ ticket: value, expires_at: "2026-12-09T12:00:30.000Z" });

class FakeSocket {
  static instances: FakeSocket[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close = vi.fn();
  send = vi.fn();

  constructor(
    readonly url: URL,
    readonly protocol: string,
  ) {
    FakeSocket.instances.push(this);
  }

  frame(frame: unknown) {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }

  confirm() {
    this.frame({ type: "welcome" });
    this.frame({ type: "confirm_subscription", identifier });
  }
}

const advance = (milliseconds = 0) => vi.advanceTimersByTimeAsync(milliseconds);
const latestSocket = () => FakeSocket.instances[FakeSocket.instances.length - 1];
const start = () => connectShoppingList("menu", read, receive);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal("window", { location: { origin: "https://app.example.test" } });
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.spyOn(Math, "random").mockReturnValue(0);
  FakeSocket.instances = [];
  issueTicket
    .mockReset()
    .mockImplementation(async () => ticket(`ticket-${issueTicket.mock.calls.length}`));
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("retryDelay", () => {
  it("jittered retries double until reaching the cap", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((failures) => retryDelay(failures, 0))).toEqual([
      800, 1600, 3200, 6400, 12800, 24000, 24000,
    ]);
    expect(retryDelay(0, 1)).toBe(1000);
    expect(retryDelay(500, 1)).toBe(30000);
  });
});

describe("connectShoppingList", () => {
  it("opens only after a new ticket resolves, and uses each ticket once", async () => {
    let resolve!: (issued: ReturnType<typeof ticket>) => void;
    issueTicket
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockImplementationOnce(() => new Promise((done) => (resolve = done)));
    const stop = start();
    await advance(799);
    expect(issueTicket).toHaveBeenCalledTimes(1);
    expect(FakeSocket.instances).toEqual([]);

    await advance(1);
    expect(issueTicket).toHaveBeenCalledTimes(2);
    expect(FakeSocket.instances).toEqual([]);
    resolve(ticket("one+two"));
    await advance();
    expect(latestSocket().url.href).toBe("wss://api.example.test/cable?ticket=one%2Btwo");
    expect(latestSocket().protocol).toBe("actioncable-v1-json");
    latestSocket().onerror?.();
    await advance(1600);
    expect(issueTicket).toHaveBeenCalledTimes(3);
    expect(FakeSocket.instances.map(({ url }) => url.searchParams.get("ticket"))).toEqual([
      "one+two",
      "ticket-3",
    ]);
    stop();
  });

  it("resets backoff only after a confirmed socket receives a ping", async () => {
    const stop = start();
    await advance();
    latestSocket().confirm();
    latestSocket().onclose?.();
    await advance(800);
    latestSocket().confirm();
    latestSocket().onclose?.();
    await advance(1599);
    expect(issueTicket).toHaveBeenCalledTimes(2);

    await advance(1);
    latestSocket().confirm();
    latestSocket().frame({ type: "ping" });
    latestSocket().onclose?.();
    await advance(800);
    expect(issueTicket).toHaveBeenCalledTimes(4);
    stop();
  });

  it("aborts a pending ticket and ignores a late result after stopping", async () => {
    let resolve!: (issued: ReturnType<typeof ticket>) => void;
    issueTicket.mockImplementationOnce(() => new Promise((done) => (resolve = done)));
    const stop = start();
    stop();
    expect(issueTicket.mock.calls[0][0].aborted).toBe(true);
    resolve(ticket("late"));
    await advance(60_000);
    expect(FakeSocket.instances).toEqual([]);
    expect(issueTicket).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(read).not.toHaveBeenCalled();
  });

  it("closes a connecting socket and ignores its detached handlers after stopping", async () => {
    const stop = start();
    await advance();
    const socket = latestSocket();
    const { onmessage, onclose, onerror } = socket;
    stop();
    expect(socket.close).toHaveBeenCalledTimes(1);
    expect([socket.onmessage, socket.onclose, socket.onerror]).toEqual([null, null, null]);
    onmessage?.({ data: JSON.stringify({ type: "welcome" }) });
    onclose?.();
    onerror?.();
    await advance(60_000);
    expect(socket.send).not.toHaveBeenCalled();
    expect(issueTicket).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores malformed frames and late events from an ended attempt", async () => {
    const stop = start();
    await advance();
    const first = latestSocket();
    first.confirm();
    expect(first.send).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify({ command: "subscribe", identifier }),
    );
    const { onmessage, onclose } = first;
    first.frame({ type: "disconnect", reason: "database_busy", reconnect: true });
    await advance(800);
    const second = latestSocket();
    second.confirm();
    onclose?.();
    const valid = { identifier, message: { type: "menu_changed" } };
    onmessage?.({ data: JSON.stringify(valid) });
    second.onmessage?.({ data: "invalid JSON" });
    second.frame(null);
    second.frame({ ...valid, identifier: "another subscription" });
    second.frame(valid);
    expect(receive).toHaveBeenCalledExactlyOnceWith(valid.message);
    expect(read).toHaveBeenCalledTimes(2);
    expect(first.close).toHaveBeenCalledTimes(1);
    expect(second.close).not.toHaveBeenCalled();
    stop();
  });

  it("times out a hanging ticket and a socket that never confirms", async () => {
    issueTicket.mockImplementationOnce(() => new Promise(() => {}));
    const stop = start();
    await advance(9999);
    expect(issueTicket.mock.calls[0][0].aborted).toBe(false);
    await advance(1);
    expect(issueTicket.mock.calls[0][0].aborted).toBe(true);
    await advance(800);
    const socket = latestSocket();
    socket.frame({ type: "welcome" });
    await advance(9000);
    socket.frame({ type: "ping" });
    await advance(1000);
    expect(socket.close).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
    await advance(1600);
    expect(issueTicket).toHaveBeenCalledTimes(3);
    stop();
  });

  it("requests a fresh ticket without reading after a disconnect before confirmation", async () => {
    const stop = start();
    await advance();
    const socket = latestSocket();
    socket.frame({ type: "welcome" });
    socket.frame({ type: "disconnect", reason: "remote", reconnect: false });
    expect(socket.close).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
    await advance(800);
    expect(issueTicket).toHaveBeenCalledTimes(2);
    expect(latestSocket().url.searchParams.get("ticket")).toBe("ticket-2");
    stop();
  });

  it("reads on rejection and stops retrying when disposed during backoff", async () => {
    const stop = start();
    await advance();
    const socket = latestSocket();
    socket.frame({ type: "welcome" });
    socket.frame({ type: "reject_subscription", identifier });
    expect(read).toHaveBeenCalledOnce();
    expect(socket.close).toHaveBeenCalledOnce();
    stop();
    await advance(60_000);
    expect(issueTicket).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives a confirmed socket ten seconds from its last frame before closing silently", async () => {
    const stop = start();
    await advance();
    const socket = latestSocket();
    await advance(9500);
    socket.confirm();
    await advance(9500);
    socket.frame({ type: "ping" });
    await advance(9999);
    expect(socket.close).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledOnce();
    await advance(1);
    expect(socket.close).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
    await advance(800);
    expect(issueTicket).toHaveBeenCalledTimes(2);
    stop();
  });
});
