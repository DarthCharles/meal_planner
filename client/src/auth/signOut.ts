import { accountApi, closeSession, isSessionClosed, subscribeToSession } from "../api";
import { queryClient } from "../queryClient";

const channel =
  typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("comal.auth");
channel?.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  if (data === "sign-out") closeSession();
});

subscribeToSession(() => void queryClient.cancelQueries().then(() => queryClient.clear()));

// A page restored from the back/forward cache still shows what it showed when it left,
// such as a pending button, and its session stays closed. Every page that left to sign
// in or out had closed it, so load such a page again.
window.addEventListener("pageshow", ({ persisted }) => {
  if (persisted && isSessionClosed()) window.location.reload();
});

/** Closes the session in every tab. */
function closeEverySession() {
  closeSession();
  channel?.postMessage("sign-out");
}

// Whether this tab is on its way out by its own sign-out.
let leaving = false;
let deadline: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function setLeaving(value: boolean) {
  leaving = value;
  if (!value) clearTimeout(deadline);
  listeners.forEach((listener) => listener());
}

// A cancelled visit to Auth0, or a request that never answers, must not keep the closed tab
// waiting. A session closes once, so there is one deadline at most.
subscribeToSession(() => {
  if (leaving) deadline = setTimeout(() => setLeaving(false), 10_000);
});

export const isLeaving = () => leaving;

export function subscribeToLeaving(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ends the session, then leaves for Auth0 to end its session too. */
export async function signOut({ accountDeleted = false } = {}) {
  // Marked before the session can close, so the landing never shows on the way out.
  setLeaving(true);
  // A deleted account's data goes even if signing out fails.
  if (accountDeleted) closeEverySession();
  try {
    const { sign_out_url } = await accountApi.signOut();
    closeEverySession();
    window.location.assign(sign_out_url);
  } catch (error) {
    setLeaving(false);
    throw error;
  }
}
