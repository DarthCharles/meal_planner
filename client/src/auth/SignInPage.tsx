import { Button, ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";
import { LoaderCircle } from "@darthcharles/greda/icons";

import { BrandMark } from "../components/BrandMark";
import { FlowerArt } from "../components/FlowerArt";
import { useI18n } from "../i18n";
import { SignInTicket } from "./SignInTicket";

type SignInState = "ready" | "redirecting" | "offline" | "failed";
type SignInPageProps =
  | { state: "insecure"; returning?: never; onSignIn?: never }
  | { state: SignInState; returning: boolean; onSignIn: () => void };

function SignInLanguage({ onField = false }: { onField?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const fieldItemStyle = onField
    ? "max-wide:data-[state=on]:bg-primary-foreground max-wide:data-[state=on]:text-action max-wide:data-[state=off]:hover:bg-primary-foreground/15 max-wide:data-[state=off]:hover:text-primary-foreground max-wide:focus-visible:ring-primary-foreground"
    : "";

  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label={t("app_header.language")}
      className={`w-fit shrink-0 flex-nowrap gap-3xs rounded-full border border-secondary bg-card p-3xs text-card-foreground wide:absolute wide:top-[3.5rem] wide:right-3xl ${onField ? "max-wide:border-primary-foreground/30 max-wide:bg-transparent max-wide:text-primary-foreground" : ""}`}
      value={locale}
      onValueChange={(code) => {
        if (code === "en" || code === "es") setLocale(code);
      }}
    >
      <ToggleGroupItem
        value="en"
        lang="en"
        aria-label="English"
        className={`min-h-11 min-w-11 rounded-full text-label ${fieldItemStyle}`}
      >
        EN
      </ToggleGroupItem>
      <ToggleGroupItem
        value="es"
        lang="es"
        aria-label="Español"
        className={`min-h-11 min-w-11 rounded-full text-label ${fieldItemStyle}`}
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
    <main className="mx-auto flex min-h-svh w-full max-w-[28rem] flex-col bg-background pb-[clamp(1.5rem,4.75svh,2.5rem)] wide:relative wide:grid wide:max-w-none wide:grid-cols-2 wide:p-md">
      {returning ? (
        <div className="px-lg pt-[clamp(1.5rem,6svh,3.25rem)] wide:grid wide:grid-rows-[2.75rem_1fr_2.75rem] wide:rounded-[30px] wide:surface-secondary wide:p-2xl">
          <header className="flex items-center justify-between gap-sm">
            <div className="flex items-center gap-xs text-action">
              <BrandMark />
              <h1 className="m-0 text-title">Comal</h1>
            </div>
            <SignInLanguage />
          </header>
          <SignInTicket status={status} />
        </div>
      ) : (
        <header className="flex min-h-[min(58svh,30.625rem)] flex-col justify-between gap-xl rounded-b-[30px] bg-primary px-lg pt-[clamp(1.5rem,6.6svh,3.5rem)] pb-[2.5rem] text-primary-foreground min-[390px]:px-[1.75rem] tablet:mt-md tablet:rounded-[30px] wide:mt-0 wide:min-h-0 wide:justify-end wide:p-3xl">
          <div>
            <FlowerArt className="mb-lg size-[5.75rem] wide:mb-[2.25rem] wide:size-[7.5rem] [&_g]:fill-current" />
            <h1 className="m-0 font-heading text-[clamp(3rem,16vw,4rem)] leading-none font-semibold tracking-tight wide:text-[clamp(4.5rem,8vw,7rem)]">
              Comal
            </h1>
          </div>
          <div className="order-first self-end wide:contents">
            <SignInLanguage onField />
          </div>
        </header>
      )}
      <div className="contents wide:grid wide:place-items-center wide:px-2xl wide:py-[6rem]">
        <div className="contents wide:block wide:w-full wide:max-w-[25rem]">
          {returning ? (
            <p className="mx-auto mt-3xl mb-0 max-w-[18ch] text-center font-heading text-balance text-[1.5rem] leading-tight wide:mx-0 wide:mt-0 wide:mb-[2.5rem] wide:max-w-none wide:text-left wide:text-[2.125rem] wide:font-semibold">
              {t("auth.returning_line")}
            </p>
          ) : (
            <p className="mt-xl mb-0 max-w-[32ch] px-lg text-body text-balance text-secondary min-[390px]:px-[1.75rem] wide:mt-0 wide:mb-0 wide:max-w-none wide:px-0 wide:font-heading wide:text-[2.125rem] wide:leading-tight wide:font-semibold wide:text-foreground">
              {t("app.description")}
            </p>
          )}
          <div
            className={`mt-auto grid content-start gap-xs px-lg pt-md wide:mt-0 wide:gap-sm wide:px-0 wide:pt-0 ${returning ? "" : "min-[390px]:px-[1.75rem]"}`}
          >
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
