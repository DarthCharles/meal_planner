import { useEffect } from "react";

import { createConsumer } from "@rails/actioncable";

import { API_URL } from "../../api";

const RECONCILE_INTERVAL_MS = 30_000;

export function useShoppingListSync(
  menuId: number,
  enabled: boolean,
  read: (options?: { skipIfFetching?: boolean }) => Promise<unknown>,
) {
  useEffect(() => {
    if (!enabled) return;

    const url = new URL("/cable", new URL(API_URL, window.location.origin));
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const consumer = createConsumer(url.href);
    let disposed = false;
    const sync = () => {
      if (!disposed) void read();
    };
    const subscribe = () =>
      consumer.subscriptions.create(
        { channel: "ShoppingListChannel", menu_id: menuId },
        {
          connected: sync,
          rejected: sync,
          received(message: unknown) {
            if (
              typeof message === "object" &&
              message !== null &&
              "type" in message &&
              message.type === "shopping_list_changed" &&
              "menu_id" in message &&
              message.menu_id === menuId
            ) {
              sync();
            }
          },
        },
      );
    let subscription: ReturnType<typeof subscribe> | undefined;
    // React may replay the effect before the page has actually mounted.
    queueMicrotask(() => {
      if (!disposed) subscription = subscribe();
    });

    let interval: number | undefined;
    function reconcileWhileVisible() {
      window.clearInterval(interval);
      interval = undefined;
      if (document.visibilityState !== "visible") return;
      interval = window.setInterval(() => {
        if (document.visibilityState === "visible") void read({ skipIfFetching: true });
      }, RECONCILE_INTERVAL_MS);
    }
    function visibilityChanged() {
      reconcileWhileVisible();
      if (document.visibilityState === "visible") sync();
    }

    reconcileWhileVisible();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.clearInterval(interval);
      subscription?.unsubscribe();
      consumer.disconnect();
    };
  }, [enabled, menuId, read]);
}
