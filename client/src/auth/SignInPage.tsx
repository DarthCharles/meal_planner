import { LanguageLinks } from "../components/LanguageLinks";
import { useI18n } from "../i18n";
import { SignInButton } from "./SignInButton";

type SignInPageProps = {
  state: "ready" | "redirecting" | "offline" | "failed";
  onSignIn: () => void;
};

// The `beside` variant of styles.css, for the photo cropped to match it.
const besideQuery = "(min-width: 901px), (orientation: landscape) and (max-height: 500px)";

export function SignInPage({ state, onSignIn }: SignInPageProps) {
  const { t } = useI18n();

  return (
    <main className="relative isolate flex min-h-svh flex-col justify-end bg-background p-lg beside:justify-center beside:px-[max(var(--space-xl),7vw)] beside:py-xl">
      <picture>
        <source media={besideQuery} srcSet="/images/landing-wide.webp" />
        <img
          src="/images/landing-portrait.webp"
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      </picture>
      <div className="mx-auto w-full max-w-[25rem] text-center beside:mx-0 beside:max-w-[min(27rem,42vw)] beside:text-left">
        <p className="m-0 font-heading text-[1.5rem] leading-none font-semibold tracking-[-.02em] text-action wide:text-[2rem]">
          comal
        </p>
        <h1 className="mt-sm mb-2xs text-title text-balance wide:mt-lg wide:mb-sm wide:text-[3rem] wide:leading-[1.1]">
          {t("auth.welcome_title")}
        </h1>
        <p className="m-0 text-body text-secondary wide:text-lg">{t("auth.welcome_support")}</p>
        <p role="status" className="mt-sm mb-0 text-body font-medium empty:mt-0">
          {state === "offline" ? t("auth.offline") : null}
        </p>
        {state === "failed" && (
          <p role="alert" className="mt-sm mb-0 text-body font-medium text-destructive">
            {t("auth.sign_in_failed")}
          </p>
        )}
        <div className="mt-md wide:mt-lg wide:max-w-[20rem]">
          <SignInButton
            loading={state === "redirecting"}
            disabled={state === "offline"}
            onClick={onSignIn}
          >
            {t(state === "failed" ? "auth.retry" : "auth.sign_in")}
          </SignInButton>
        </div>
        {/* Beside the photo, the offset lines up the first word with the title. */}
        <LanguageLinks className="mt-2xs justify-center beside:-ml-sm beside:justify-start beside:*:justify-start" />
      </div>
    </main>
  );
}
