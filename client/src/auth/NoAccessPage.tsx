import { Card } from "@darthcharles/greda";
import { useMutation } from "@tanstack/react-query";

import { useI18n } from "../i18n";
import {
  SignInActions,
  SignInButton,
  signInCardWidth,
  SignInHeadline,
  SignInLayout,
} from "./SignInLayout";
import { signOut } from "./signOut";

function PlaceCard() {
  const { t } = useI18n();

  return (
    <div className="my-[clamp(var(--space-xs),calc(6svh_-_var(--space-lg)),var(--space-3xl))] grid place-items-center px-xs tablet:px-xl wide:my-0 wide:px-0">
      <Card
        aria-hidden="true"
        data-testid="place-card"
        className={`overflow-hidden ${signInCardWidth}`}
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
    <SignInLayout variant="no-access" artifact={<PlaceCard />}>
      <div className="grid gap-sm px-lg wide:gap-md wide:px-0 wide:pb-xl">
        <SignInHeadline as="h1" className="mt-0">
          {t(`auth.${reason}_title`)}
        </SignInHeadline>
        <p className="m-0 text-body text-secondary">{t(`auth.${reason}_message`)}</p>
      </div>
      <SignInActions>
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
      </SignInActions>
    </SignInLayout>
  );
}
