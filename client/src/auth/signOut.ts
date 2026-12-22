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
export function closeEverySession() {
  closeSession();
  channel?.postMessage("sign-out");
}

/** Ends the session, then leaves for Auth0 to end its session too. */
export async function signOut() {
  const { sign_out_url } = await accountApi.signOut();
  closeEverySession();
  window.location.assign(sign_out_url);
}
