import { Card } from "@darthcharles/greda";
import { useMutation } from "@tanstack/react-query";

import { Brand } from "../components/Brand";
import { useI18n } from "../i18n";
import { SignInButton } from "./SignInButton";
import { signOut } from "./signOut";

function PlaceCard() {
  const { t } = useI18n();

  return (
    <div className="my-[clamp(var(--space-xs),calc(6svh_-_var(--space-lg)),var(--space-3xl))] grid place-items-center px-xs tablet:px-xl wide:my-0 wide:px-0">
      <Card
        aria-hidden="true"
        data-testid="place-card"
        className="w-full max-w-[19rem] overflow-hidden wide:max-w-[21.25rem]"
      >
        <div className="h-xl border-b border-secondary surface-secondary" />
        <div className="p-md text-center tablet:p-lg">
          <p className="m-0 font-heading text-[clamp(1rem,2.8svh,1.25rem)] leading-tight font-normal wrap-anywhere">
            {t("auth.place_card_you")}
          </p>
          <div className="mx-lg mt-md mb-sm border-t border-secondary" />
          <p className="m-0 text-caption text-secondary">{t("auth.place_card_status")}</p>
        </div>
      </Card>
    </div>
  );
}

type NoAccessReason = "email_in_use" | "no_account";

export function NoAccessPage({ reason }: { reason: NoAccessReason }) {
  const { t } = useI18n();
  const { mutate: leave, isPending, isSuccess, isError } = useMutation({ mutationFn: signOut });
  // Stays pending after success, while the browser leaves for Auth0.
  const signingOut = isPending || isSuccess;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[28rem] flex-col overflow-x-clip bg-background pb-[clamp(1.5rem,4.75svh,2.5rem)] wide:relative wide:grid wide:max-w-none wide:grid-cols-2 wide:p-md">
      <div className="px-lg pt-[clamp(1.5rem,6svh,3.25rem)] wide:grid wide:grid-rows-[2.75rem_1fr_2.75rem] wide:rounded-xl wide:surface-secondary wide:p-2xl">
        <header className="flex items-center">
          <Brand nameAs="span" />
        </header>
        <PlaceCard />
      </div>
      <div className="contents wide:grid wide:place-items-center wide:px-2xl wide:py-[6rem]">
        <div className="contents wide:block wide:w-full wide:max-w-[25rem]">
          <div className="grid gap-sm px-lg wide:gap-md wide:px-0 wide:pb-xl">
            <h1 className="m-0 font-heading text-[1.5rem] leading-tight text-balance wide:text-[2.125rem] wide:font-semibold">
              {t(`auth.${reason}_title`)}
            </h1>
            <p className="m-0 text-body text-secondary">{t(`auth.${reason}_message`)}</p>
          </div>
          <div className="mt-auto grid content-start gap-xs px-lg pt-md wide:mt-0 wide:gap-sm wide:px-0 wide:pt-0">
            <p role="status" className="sr-only">
              {signingOut ? t("auth.signing_out") : null}
            </p>
            {isError && (
              <p role="alert" className="m-0 text-body text-destructive">
                {t("auth.sign_out_failed")}
              </p>
            )}
            <SignInButton loading={signingOut} onClick={() => leave()}>
              {t("auth.sign_out")}
            </SignInButton>
          </div>
        </div>
      </div>
    </main>
  );
}
