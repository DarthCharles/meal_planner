import { AccessTokenError } from "./errors";

type TokenOptions = { cacheMode: "off" };
type GetAccessToken = (options?: TokenOptions) => Promise<string | undefined>;
type RenewedToken = { rejectedToken: string; token: string };
export type Session = {
  getAccessToken: GetAccessToken;
  renewal?: Promise<string>;
  lastRenewal?: RenewedToken;
};

let auth: Session | undefined;
let signInRequired = false;
const signInListeners = new Set<() => void>();

export function registerAccessTokenGetter(getAccessToken: GetAccessToken) {
  if (signInRequired || auth?.getAccessToken === getAccessToken) return;
  auth = { getAccessToken };
}

export function activeSession() {
  return auth;
}

export function getSignInRequired() {
  return signInRequired;
}

export function subscribeToSignInRequired(listener: () => void) {
  signInListeners.add(listener);
  return () => {
    signInListeners.delete(listener);
  };
}

export function requireSignIn() {
  if (signInRequired) return;
  signInRequired = true;
  auth = undefined;
  signInListeners.forEach((listener) => listener());
}

export function checkSession(session: Session, signal?: AbortSignal | null) {
  signal?.throwIfAborted();
  if (signInRequired || session !== auth) throw new AccessTokenError();
}

export async function accessToken(session: Session, options?: TokenOptions) {
  checkSession(session);
  let token: string | undefined;
  try {
    token = await (options ? session.getAccessToken(options) : session.getAccessToken());
  } catch (error) {
    if (
      session === auth &&
      typeof error === "object" &&
      error !== null &&
      "error" in error &&
      (error.error === "login_required" ||
        error.error === "consent_required" ||
        error.error === "interaction_required")
    ) {
      requireSignIn();
    }
    throw new AccessTokenError(error);
  }
  checkSession(session);
  if (!token) throw new AccessTokenError();
  return token;
}

export function tokenForRequest(session: Session, sdkToken: string) {
  const renewalAtSend = session.lastRenewal;
  // A lookup that overlaps renewal can return the rejected token, even after renewal completes.
  const token = renewalAtSend?.rejectedToken === sdkToken ? renewalAtSend.token : sdkToken;
  return { token, renewalAtSend };
}

export function renewAccessToken(
  session: Session,
  rejectedToken: string,
  renewalAtSend?: RenewedToken,
) {
  // Concurrent 401s wait on the same forced renewal.
  if (session.renewal) return session.renewal;
  // A late 401 reuses the renewal that completed after its request was sent.
  if (session.lastRenewal && session.lastRenewal !== renewalAtSend) {
    return Promise.resolve(session.lastRenewal.token);
  }

  session.renewal = accessToken(session, { cacheMode: "off" })
    .then((token) => {
      checkSession(session);
      session.lastRenewal = { rejectedToken, token };
      return token;
    })
    .finally(() => {
      session.renewal = undefined;
    });
  return session.renewal;
}
