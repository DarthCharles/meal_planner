import { type ReactNode, useState, useSyncExternalStore } from "react";

import { LoaderCircle } from "@darthcharles/greda/icons";
import { Navigate, Outlet, useLocation } from "react-router";

import { accountApi, isSessionClosed, subscribeToSession } from "../api";
import { CollectionError } from "../components/CollectionError";
import { getLocale, useI18n } from "../i18n";
import { errorMessage } from "../i18n/apiMessages";
import { NoAccessPage } from "./NoAccessPage";
import { useMe } from "./queries";
import { SignInPage } from "./SignInPage";
import { isLeaving, subscribeToLeaving } from "./signOut";

function subscribeToConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

const isOnline = () => navigator.onLine;

function SignInScreen({ returnTo, failed }: { returnTo: string; failed: boolean }) {
  const online = useSyncExternalStore(subscribeToConnection, isOnline);
  const [redirecting, setRedirecting] = useState(false);

  function signIn() {
    setRedirecting(true);
    // Replacing this entry makes Back skip the sign-in screen afterward.
    window.location.replace(accountApi.signInUrl(returnTo, getLocale()));
  }

  let state: "ready" | "redirecting" | "offline" | "failed" = failed ? "failed" : "ready";
  if (redirecting) state = "redirecting";
  if (!online) state = "offline";
  return <SignInPage state={state} onSignIn={signIn} />;
}

/** The screen between the app and the landing. */
function GateScreen({ children }: { children: ReactNode }) {
  return <main className="grid min-h-svh place-items-center bg-background p-lg">{children}</main>;
}

function Waiting({ message }: { message: string }) {
  return (
    <p role="status" className="flex items-center gap-xs text-body text-secondary">
      <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
      {message}
    </p>
  );
}

// Set by the API when a sign-in ends without a session. It says which signed-out
// screen to show, and only the account check says whether to show one at all.
const SIGN_IN_RESULT = "sign_in";

export function SignedInRoute() {
  const closed = useSyncExternalStore(subscribeToSession, isSessionClosed);
  const leaving = useSyncExternalStore(subscribeToLeaving, isLeaving);
  const { pathname, search, hash } = useLocation();
  const { t } = useI18n();

  if (!closed) return <AccountRoute />;
  const result = new URLSearchParams(search).get(SIGN_IN_RESULT);
  if (result === "email_in_use" || result === "no_account") {
    // It reports its own sign-out, and stays until the browser leaves.
    return <NoAccessPage reason={result} />;
  }
  if (leaving) {
    return (
      <GateScreen>
        <Waiting message={t("auth.signing_out")} />
      </GateScreen>
    );
  }
  return (
    <SignInScreen
      returnTo={result ? "/" : `${pathname}${search}${hash}`}
      failed={result === "failed"}
    />
  );
}

function AccountRoute() {
  const { data: account, isPending, error, isFetching, refetch } = useMe();
  const { pathname, search, hash } = useLocation();
  const { t } = useI18n();

  if (account) {
    const query = new URLSearchParams(search);
    if (!query.has(SIGN_IN_RESULT)) return <Outlet />;
    // The app is open, so the result is stale and must not outlive this address.
    query.delete(SIGN_IN_RESULT);
    return <Navigate replace to={{ pathname, search: query.toString(), hash }} />;
  }

  return (
    <GateScreen>
      {isPending ? (
        <Waiting message={t("auth.checking_account")} />
      ) : (
        <CollectionError
          message={errorMessage(error)}
          retryLabel={t("auth.retry")}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      )}
    </GateScreen>
  );
}
