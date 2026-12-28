import { useEffect, useState, useSyncExternalStore } from "react";

import { LoaderCircle } from "@darthcharles/greda/icons";
import { Navigate, Outlet, useLocation } from "react-router";

import { accountApi, isSessionClosed, subscribeToSession } from "../api";
import { CollectionError } from "../components/CollectionError";
import { getLocale, useI18n } from "../i18n";
import { errorMessage } from "../i18n/apiMessages";
import { hasSignedInOnDevice, rememberSignInOnDevice } from "./deviceSignIn";
import { NoAccessPage } from "./NoAccessPage";
import { useMe } from "./queries";
import { SignInPage } from "./SignInPage";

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
  const [returning] = useState(hasSignedInOnDevice);
  const [redirecting, setRedirecting] = useState(false);

  function signIn() {
    setRedirecting(true);
    // Replacing this entry makes Back skip the sign-in screen afterward.
    window.location.replace(accountApi.signInUrl(returnTo, getLocale()));
  }

  let state: "ready" | "redirecting" | "offline" | "failed" = failed ? "failed" : "ready";
  if (redirecting) state = "redirecting";
  if (!online) state = "offline";
  return <SignInPage returning={returning} state={state} onSignIn={signIn} />;
}

// Set by the API when a sign-in ends without a session. It says which signed-out
// screen to show, and only the account check says whether to show one at all.
const SIGN_IN_RESULT = "sign_in";

export function SignedInRoute() {
  const closed = useSyncExternalStore(subscribeToSession, isSessionClosed);
  const { pathname, search, hash } = useLocation();

  if (!closed) return <AccountRoute />;
  const result = new URLSearchParams(search).get(SIGN_IN_RESULT);
  if (result === "email_in_use" || result === "no_account") {
    return <NoAccessPage reason={result} />;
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

  useEffect(() => {
    if (account) rememberSignInOnDevice();
  }, [account]);

  if (account) {
    const query = new URLSearchParams(search);
    if (!query.has(SIGN_IN_RESULT)) return <Outlet />;
    // The app is open, so the result is stale and must not outlive this address.
    query.delete(SIGN_IN_RESULT);
    return <Navigate replace to={{ pathname, search: query.toString(), hash }} />;
  }

  return (
    <main className="grid min-h-svh place-items-center bg-background p-lg">
      {isPending ? (
        <p role="status" className="flex items-center gap-xs text-body text-secondary">
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
          {t("auth.checking_account")}
        </p>
      ) : (
        <CollectionError
          message={errorMessage(error)}
          retryLabel={t("auth.retry")}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      )}
    </main>
  );
}
