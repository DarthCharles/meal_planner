import { useEffect, useState, useSyncExternalStore } from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { LoaderCircle } from "@darthcharles/greda/icons";
import { Navigate, Outlet, useLocation } from "react-router";

import { getSessionBlock, subscribeToSessionBlock } from "../api";
import { CollectionError } from "../components/CollectionError";
import { getLocale, useI18n } from "../i18n";
import { errorMessage } from "../i18n/apiMessages";
import { auth0Locale } from "./auth0Locale";
import { hasSignedInOnDevice, rememberSignInOnDevice } from "./deviceSignIn";
import { NoAccessPage } from "./NoAccessPage";
import { useMe } from "./queries";
import { safeReturnTo } from "./returnTo";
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
  const { loginWithRedirect } = useAuth0();
  const online = useSyncExternalStore(subscribeToConnection, isOnline);
  const [returning] = useState(hasSignedInOnDevice);
  const [redirectState, setRedirectState] = useState<"ready" | "redirecting" | "failed">("ready");
  const state = !online
    ? "offline"
    : failed && redirectState === "ready"
      ? "failed"
      : redirectState;

  async function signIn() {
    setRedirectState("redirecting");
    try {
      await loginWithRedirect({
        authorizationParams: { ui_locales: auth0Locale(getLocale()) },
        appState: { returnTo: safeReturnTo(returnTo, window.location.origin) },
        openUrl: (url) => window.location.replace(url),
      });
    } catch {
      setRedirectState("failed");
    }
  }

  return <SignInPage returning={returning} state={state} onSignIn={signIn} />;
}

export function SignedInRoute() {
  const { isAuthenticated, error } = useAuth0();
  const sessionBlock = useSyncExternalStore(subscribeToSessionBlock, getSessionBlock);
  const { pathname, search, hash } = useLocation();
  const signedIn = isAuthenticated && !error && sessionBlock !== "sign-in";

  if (!signedIn) {
    return <SignInScreen returnTo={`${pathname}${search}${hash}`} failed={Boolean(error)} />;
  }

  if (sessionBlock === "account") return <NoAccessPage />;

  return <AccountRoute />;
}

function AccountRoute() {
  const { data: account, isPending, error, isFetching, refetch } = useMe();
  const { t } = useI18n();

  useEffect(() => {
    if (account) rememberSignInOnDevice();
  }, [account]);

  if (account) return <Outlet />;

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

export function AuthCallbackRoute() {
  const { error } = useAuth0();

  if (error) return <SignInScreen returnTo="/" failed />;

  return <Navigate to="/" replace />;
}
