import { useEffect, useRef } from "react";

import { createConsumer } from "@rails/actioncable";

import { API_URL } from "../../api";
import type { ShoppingListEvent } from "../../types";
import { isShoppingListEvent } from "./shoppingSync";

const VERSION_CHECK_INTERVAL_MS = 60_000;

/**
 * Follows a menu's checklist over Action Cable. Events go to `onEvent`; connecting,
 * a rejected subscription, returning to the foreground, and a timer while visible
 * each `read` the list, which costs a `304` when nothing changed.
 */
export function useShoppingListSync(
  menuId: string,
  enabled: boolean,
  read: () => Promise<unknown>,
  onEvent: (event: ShoppingListEvent) => void,
) {
  // The connection lives as long as the menu; it calls whichever callbacks are current.
  const callbacks = useRef({ read, onEvent });
  useEffect(() => {
    callbacks.current = { read, onEvent };
  });
  useEffect(() => {
    if (!enabled) return;

    const url = new URL("/cable", new URL(API_URL, window.location.origin));
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const consumer = createConsumer(url.href);
    let disposed = false;
    const sync = () => {
      if (!disposed) void callbacks.current.read();
    };
    const subscribe = () =>
      consumer.subscriptions.create(
        { channel: "ShoppingListChannel", menu_id: menuId },
        {
          connected: sync,
          rejected: sync,
          received(message: unknown) {
            if (!disposed && isShoppingListEvent(message, menuId))
              callbacks.current.onEvent(message);
          },
        },
      );
    let subscription: ReturnType<typeof subscribe> | undefined;
    // React may replay the effect before the page has actually mounted.
    queueMicrotask(() => {
      if (!disposed) subscription = subscribe();
    });

    let interval: number | undefined;
    function checkWhileVisible() {
      window.clearInterval(interval);
      interval = undefined;
      if (document.visibilityState !== "visible") return;
      interval = window.setInterval(sync, VERSION_CHECK_INTERVAL_MS);
    }
    function visibilityChanged() {
      checkWhileVisible();
      if (document.visibilityState === "visible") sync();
    }

    checkWhileVisible();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.clearInterval(interval);
      subscription?.unsubscribe();
      consumer.disconnect();
    };
  }, [enabled, menuId]);
}
