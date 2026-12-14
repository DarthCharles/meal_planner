import { Button, ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";
import { LoaderCircle } from "@darthcharles/greda/icons";

import { BrandMark } from "../components/BrandMark";
import { useI18n } from "../i18n";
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
    <main className="mx-auto flex min-h-svh w-full max-w-[28rem] flex-col overflow-x-clip bg-background pb-[clamp(1.5rem,4.75svh,2.5rem)] wide:relative wide:grid wide:max-w-none wide:grid-cols-2 wide:p-md">
      <div
        className={`wide:grid wide:grid-rows-[2.75rem_1fr_2.75rem] wide:rounded-[30px] wide:surface-secondary wide:p-2xl ${returning ? "px-lg pt-[clamp(1.5rem,6svh,3.25rem)]" : "contents"}`}
      >
        <header
          className={`flex items-center justify-between gap-sm ${returning ? "" : "max-wide:mb-xl max-wide:px-lg max-wide:pt-[clamp(1.5rem,6svh,3.25rem)]"}`}
        >
          <div className="flex items-center gap-xs text-action">
            <BrandMark />
            <h1 className="m-0 text-title">Comal</h1>
          </div>
          <SignInLanguage />
        </header>
        {returning ? <SignInTicket status={status} /> : <SignInMenuDeck />}
      </div>
      <div className="contents wide:grid wide:place-items-center wide:px-2xl wide:py-[6rem]">
        <div className="contents wide:block wide:w-full wide:max-w-[25rem]">
          <p
            className={`mx-auto mb-0 text-center font-heading text-balance text-[1.5rem] leading-tight wide:mx-0 wide:mt-0 wide:mb-[2.5rem] wide:max-w-none wide:text-left wide:text-[2.125rem] wide:font-semibold ${returning ? "mt-3xl max-w-[18ch]" : "mt-xl max-w-[24ch]"}`}
          >
            {t(returning ? "auth.returning_line" : "app.description")}
          </p>
          <div className="mt-auto grid content-start gap-xs px-lg pt-md wide:mt-0 wide:gap-sm wide:px-0 wide:pt-0">
            {!returning && <div className="text-body text-secondary">{status}</div>}
            {state !== "insecure" && (
              <>
                <Button
                  size="lg"
                  className="min-h-[3.25rem] w-full text-body font-semibold"
                  loading={state === "redirecting"}
                  disabled={state === "offline"}
                  onClick={onSignIn}
                >
                  {state === "redirecting" && (
                    <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
                  )}
                  {t(state === "failed" ? "auth.retry" : "auth.sign_in")}
                </Button>
                <p className="m-0 text-center text-caption text-secondary">
                  {t("auth.auth0_caption")}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
