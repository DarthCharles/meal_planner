import { useSyncExternalStore } from "react";

import { localDateKey } from "./menuDates";

function subscribe(onChange: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(refresh, midnight.getTime() - now.getTime());
  }
  function refresh() {
    onChange();
    schedule();
  }
  schedule();
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

function getDate() {
  return localDateKey(new Date());
}

export function useLocalDate() {
  return useSyncExternalStore(subscribe, getDate);
}
