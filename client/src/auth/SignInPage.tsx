import { ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";

import { useI18n } from "../i18n";
import { SignInActions, SignInButton, SignInHeadline, SignInLayout } from "./SignInLayout";
import { SignInMenuDeck } from "./SignInMenuDeck";
import { SignInTicket } from "./SignInTicket";

type SignInState = "ready" | "redirecting" | "offline" | "failed";
type SignInPageProps =
  | { state: "insecure"; returning?: never; onSignIn?: never }
  | { state: SignInState; returning: boolean; onSignIn: () => void };

function SignInLanguage() {
  const { locale, setLocale, t } = useI18n();

  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label={t("app_header.language")}
      className="w-fit shrink-0 flex-nowrap gap-3xs rounded-full border border-secondary bg-card p-3xs text-card-foreground wide:absolute wide:top-[3.5rem] wide:right-3xl"
      value={locale}
      onValueChange={(code) => {
        if (code === "en" || code === "es") setLocale(code);
      }}
    >
      <ToggleGroupItem
        value="en"
        lang="en"
        aria-label="English"
        className="min-h-11 min-w-11 rounded-full text-label"
      >
        EN
      </ToggleGroupItem>
      <ToggleGroupItem
        value="es"
        lang="es"
        aria-label="Español"
        className="min-h-11 min-w-11 rounded-full text-label"
      >
        ES
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function SignInStatus({
  state,
  onTicket,
}: {
  state: SignInPageProps["state"];
  onTicket?: boolean;
}) {
  const { t } = useI18n();
  const failureMessage = onTicket ? "auth.ticket_failed" : "auth.sign_in_failed";

  return (
    <div className={onTicket ? "min-h-[1lh]" : "min-h-[2lh]"}>
      <p role="status" className="m-0">
        {state === "offline" ? t(onTicket ? "auth.ticket_offline" : "auth.offline") : null}
      </p>
      {(state === "failed" || state === "insecure") && (
        <p role="alert" className="m-0 text-destructive">
          {t(state === "insecure" ? "auth.insecure_origin" : failureMessage)}
        </p>
      )}
    </div>
  );
}

export function SignInPage({ returning, state, onSignIn }: SignInPageProps) {
  const { t } = useI18n();
  const status = <SignInStatus state={state} onTicket={returning} />;

  return (
    <SignInLayout
      variant={returning ? "returning" : "welcome"}
      controls={<SignInLanguage />}
      artifact={returning ? <SignInTicket status={status} /> : <SignInMenuDeck />}
    >
      <SignInHeadline
        className={`mx-auto text-center wide:mb-[2.5rem] ${returning ? "mt-3xl max-w-[18ch]" : "mt-xl max-w-[24ch]"}`}
      >
        {t(returning ? "auth.returning_line" : "app.description")}
      </SignInHeadline>
      <SignInActions>
        {!returning && <div className="text-body text-secondary">{status}</div>}
        {state !== "insecure" && (
          <>
            <SignInButton
              loading={state === "redirecting"}
              disabled={state === "offline"}
              onClick={onSignIn}
            >
              {t(state === "failed" ? "auth.retry" : "auth.sign_in")}
            </SignInButton>
            <p className="m-0 text-center text-caption text-secondary">{t("auth.auth0_caption")}</p>
          </>
        )}
      </SignInActions>
    </SignInLayout>
  );
}
