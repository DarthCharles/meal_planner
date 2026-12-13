import { useEffect, useState, useSyncExternalStore } from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { Navigate, Outlet, useLocation } from "react-router";

import { getSignInRequired, subscribeToSignInRequired } from "../api";
import { hasSignedInOnDevice, rememberSignInOnDevice } from "./deviceSignIn";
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
        appState: { returnTo: safeReturnTo(returnTo, window.location.origin) },
      });
    } catch {
      setRedirectState("failed");
    }
  }

  return <SignInPage returning={returning} state={state} onSignIn={signIn} />;
}

export function SignedInRoute() {
  const { isAuthenticated, error } = useAuth0();
  const signInRequired = useSyncExternalStore(subscribeToSignInRequired, getSignInRequired);
  const { pathname, search, hash } = useLocation();
  const canEnter = isAuthenticated && !error && !signInRequired;

  useEffect(() => {
    if (canEnter) rememberSignInOnDevice();
  }, [canEnter]);

  if (!canEnter) {
    return <SignInScreen returnTo={`${pathname}${search}${hash}`} failed={Boolean(error)} />;
  }

  return <Outlet />;
}

export function AuthCallbackRoute() {
  const { error } = useAuth0();

  if (error) return <SignInScreen returnTo="/" failed />;

  return <Navigate to="/" replace />;
}
