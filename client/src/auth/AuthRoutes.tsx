import { type PropsWithChildren, useState, useSyncExternalStore } from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { Button, Card, CardContent } from "@darthcharles/greda";
import { Navigate, Outlet, useLocation } from "react-router";

import { getSignInRequired, subscribeToSignInRequired } from "../api";
import { useI18n } from "../i18n";
import { safeReturnTo } from "./returnTo";

function SignInCard({ children }: PropsWithChildren) {
  const { t } = useI18n();

  return (
    <main className="grid min-h-screen place-items-center px-md py-xl">
      <Card className="w-full max-w-sm">
        <CardContent className="grid gap-md p-lg">
          <h1 className="m-0 text-title">{t("auth.sign_in_title")}</h1>
          {children}
        </CardContent>
      </Card>
    </main>
  );
}

export function InsecureOriginScreen() {
  const { t } = useI18n();

  return (
    <SignInCard>
      <p className="m-0 text-body text-destructive" role="alert">
        {t("auth.insecure_origin")}
      </p>
    </SignInCard>
  );
}

function SignInScreen({ returnTo, failed }: { returnTo: string; failed: boolean }) {
  const { loginWithRedirect } = useAuth0();
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [redirectFailed, setRedirectFailed] = useState(false);
  const showError = failed || redirectFailed;

  async function signIn() {
    setPending(true);
    try {
      await loginWithRedirect({
        appState: { returnTo: safeReturnTo(returnTo, window.location.origin) },
      });
    } catch {
      setRedirectFailed(true);
      setPending(false);
    }
  }

  return (
    <SignInCard>
      {showError && (
        <p className="m-0 text-body text-destructive" role="alert">
          {t("auth.sign_in_failed")}
        </p>
      )}
      <Button className="min-h-11 justify-self-start" loading={pending} onClick={signIn}>
        {t(showError ? "auth.retry" : "auth.sign_in")}
      </Button>
    </SignInCard>
  );
}

export function SignedInRoute() {
  const { isAuthenticated, error } = useAuth0();
  const signInRequired = useSyncExternalStore(subscribeToSignInRequired, getSignInRequired);
  const { pathname, search, hash } = useLocation();

  if (error || !isAuthenticated || signInRequired) {
    return <SignInScreen returnTo={`${pathname}${search}${hash}`} failed={Boolean(error)} />;
  }

  return <Outlet />;
}

export function AuthCallbackRoute() {
  const { error } = useAuth0();

  if (error) return <SignInScreen returnTo="/" failed />;

  return <Navigate to="/" replace />;
}
