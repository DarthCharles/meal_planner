import { API_URL, realtimeApi } from "../../api";

// Rails pings every three seconds, so ten seconds allows for missed pings.
const WATCHDOG_MS = 10_000;

export function retryDelay(failures: number, random: number) {
  return Math.min(30_000, 1_000 * 2 ** failures) * (0.8 + 0.2 * random);
}

type Frame = { type?: unknown; identifier?: unknown; message?: unknown };

function parseFrame(data: unknown): Frame | undefined {
  if (typeof data !== "string") return;
  try {
    const frame: unknown = JSON.parse(data);
    if (frame && typeof frame === "object" && !Array.isArray(frame)) return frame;
  } catch {
    return;
  }
}

/**
 * Keeps a shopping list subscription alive.
 * Each attempt fetches its own ticket because Rails accepts each ticket once.
 * The returned function ends the subscription and cancels all further attempts.
 */
export function connectShoppingList(
  menuId: string,
  read: () => void,
  receive: (message: unknown) => void,
) {
  const identifier = JSON.stringify({ channel: "ShoppingListChannel", menu_id: menuId });
  let stopped = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let endAttempt: (() => void) | undefined;

  async function connect() {
    const controller = new AbortController();
    let socket: WebSocket | undefined;
    let confirmed = false;
    let watchdog = setTimeout(finish, WATCHDOG_MS);
    endAttempt = finish;

    function finish() {
      if (controller.signal.aborted) return;
      controller.abort();
      clearTimeout(watchdog);
      endAttempt = undefined;
      if (socket) {
        socket.onmessage = socket.onerror = socket.onclose = null;
        socket.close();
      }
      if (stopped) return;
      retry = setTimeout(() => void connect(), retryDelay(failures++, Math.random()));
    }

    try {
      const { ticket } = await realtimeApi.issueTicket(controller.signal);
      if (controller.signal.aborted) return;
      const url = new URL("/cable", new URL(API_URL, window.location.origin));
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("ticket", ticket);
      socket = new WebSocket(url, "actioncable-v1-json");
    } catch {
      finish();
      return;
    }

    const connection = socket;
    connection.onerror = connection.onclose = () => finish();
    connection.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (controller.signal.aborted) return;
      if (confirmed) {
        clearTimeout(watchdog);
        watchdog = setTimeout(finish, WATCHDOG_MS);
      }
      const frame = parseFrame(data);
      if (!frame) return;
      if (frame.type === "disconnect") {
        finish();
      } else if (frame.type === "welcome") {
        connection.send(JSON.stringify({ command: "subscribe", identifier }));
      } else if (frame.type === "ping" && confirmed) {
        // Wait for a ping so sockets that confirm and immediately drop keep backing off.
        failures = 0;
      } else if (frame.identifier === identifier) {
        if (frame.type === "confirm_subscription" && !confirmed) {
          confirmed = true;
          clearTimeout(watchdog);
          watchdog = setTimeout(finish, WATCHDOG_MS);
          read();
        } else if (frame.type === "reject_subscription") {
          read();
          finish();
        } else if (confirmed && frame.type === undefined && "message" in frame) {
          receive(frame.message);
        }
      }
    };
  }

  void connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    endAttempt?.();
  };
}
