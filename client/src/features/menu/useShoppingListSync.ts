import { useEffect, useRef } from "react";

import type { ShoppingListEvent } from "../../types";
import { connectShoppingList } from "./cableConnection";
import { isShoppingListEvent } from "./shoppingSync";

const VERSION_CHECK_INTERVAL_MS = 60_000;

/**
 * Follows a menu's checklist over Action Cable and polls every minute while visible.
 * Returning to the foreground opens a fresh connection and reads the list immediately.
 */
export function useShoppingListSync(
  menuId: string,
  enabled: boolean,
  read: () => Promise<unknown>,
  onEvent: (event: ShoppingListEvent) => void,
) {
  // Keep the connection for this menu while calling whichever callbacks are current.
  const callbacks = useRef({ read, onEvent });
  useEffect(() => {
    callbacks.current = { read, onEvent };
  });
  useEffect(() => {
    if (!enabled) return;

    let stopConnection: (() => void) | undefined;
    let interval: number | undefined;
    const sync = () => void callbacks.current.read();

    function stop() {
      stopConnection?.();
      stopConnection = undefined;
      window.clearInterval(interval);
      interval = undefined;
    }

    function startWhileVisible() {
      if (document.visibilityState !== "visible" || stopConnection) return;
      stopConnection = connectShoppingList(menuId, sync, (message) => {
        if (isShoppingListEvent(message, menuId)) callbacks.current.onEvent(message);
      });
      interval = window.setInterval(sync, VERSION_CHECK_INTERVAL_MS);
    }

    function visibilityChanged() {
      if (document.visibilityState === "visible") {
        startWhileVisible();
        sync();
      } else {
        stop();
      }
    }

    startWhileVisible();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      document.removeEventListener("visibilitychange", visibilityChanged);
      stop();
    };
  }, [enabled, menuId]);
}
