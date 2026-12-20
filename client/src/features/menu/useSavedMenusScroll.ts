import { useLayoutEffect, useRef } from "react";

import type { Location } from "react-router";

const savedScroll = new Map<string, number>();

export function savedMenusEntry(state: unknown) {
  if (state && typeof state === "object" && "savedMenusKey" in state) {
    const key = state.savedMenusKey;
    if (typeof key === "string" && savedScroll.has(key)) return key;
  }
}

/** Restore a history entry, including when a Back link reopens that entry's list. */
export function useSavedMenusScroll(location: Location, ready: boolean) {
  const entry = savedMenusEntry(location.state) ?? location.key;

  const visit = useRef<{ key: string; restored: boolean }>();

  useLayoutEffect(() => {
    if (visit.current?.key !== location.key) {
      visit.current = { key: location.key, restored: false };
    }
    if (!ready || visit.current.restored) return;

    window.scrollTo(0, savedScroll.get(entry) ?? 0);
    visit.current.restored = true;
    savedScroll.set(entry, window.scrollY);
  }, [entry, location.key, ready]);

  useLayoutEffect(() => {
    function remember() {
      // A browser history traversal can scroll the destination before this route unmounts.
      const historyKey = window.history.state?.key ?? "default";
      if (historyKey === location.key && visit.current?.restored) {
        savedScroll.set(entry, window.scrollY);
      }
    }

    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [entry, location.key]);

  return entry;
}
