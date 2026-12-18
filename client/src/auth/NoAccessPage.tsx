import { Fragment, useContext, useState } from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { Card } from "@darthcharles/greda";

import { useI18n } from "../i18n";
import {
  SignInActions,
  SignInButton,
  signInCardWidth,
  SignInHeadline,
  SignInLayout,
} from "./SignInLayout";
import { SignOutContext } from "./SignOutProvider";

function PlaceCard({ email, name }: { email?: string; name?: string }) {
  const { t } = useI18n();

  return (
    <div className="my-[clamp(var(--space-xs),calc(6svh_-_var(--space-lg)),var(--space-3xl))] grid place-items-center px-xs tablet:px-xl wide:my-0 wide:px-0">
      <Card
        aria-hidden="true"
        data-testid="place-card"
        className={`overflow-hidden rounded-[20px] border-secondary bg-card text-card-foreground shadow-md ${signInCardWidth}`}
      >
        <div className="h-xl border-b border-secondary surface-secondary" />
        <div className="p-md text-center tablet:p-lg">
          <p className="m-0 font-heading text-[clamp(1rem,2.8svh,1.25rem)] leading-tight font-normal wrap-anywhere">
            {email
              ? email.split(/([@.])/).map((part, index) => (
                  <Fragment key={index}>
                    {(part === "@" || part === ".") && <wbr />}
                    {part}
                  </Fragment>
                ))
              : name || t("auth.place_card_you")}
          </p>
          <div className="mx-lg mt-md mb-sm border-t border-secondary" />
          <p className="m-0 text-caption text-secondary">{t("auth.place_card_status")}</p>
        </div>
      </Card>
    </div>
  );
}

export function NoAccessPage() {
  const { user } = useAuth0();
  const signOut = useContext(SignOutContext);
  const { t } = useI18n();
  const [signOutState, setSignOutState] = useState<"idle" | "pending" | "failed">("idle");
  const signingOut = signOutState === "pending";
  const name = user?.name || user?.nickname;
  const identity = user?.email || name;

  if (!signOut) throw new Error("NoAccessPage requires SignOutProvider");

  const leaveSession = async () => {
    setSignOutState("pending");
    try {
      await signOut();
    } catch {
      setSignOutState("failed");
    }
  };

  return (
    <SignInLayout variant="no-account" artifact={<PlaceCard email={user?.email} name={name} />}>
      <div className="grid gap-sm px-lg wide:gap-md wide:px-0 wide:pb-xl">
        <SignInHeadline as="h1" className="mt-0">
          {t("auth.no_account_title")}
        </SignInHeadline>
        <p className="m-0 text-body text-secondary">{t("errors.account_required")}</p>
        {identity && <p className="sr-only">{t("auth.signed_in_as", { identity })}</p>}
      </div>
      <SignInActions>
        <p role="status" className="sr-only">
          {signingOut ? t("auth.signing_out") : null}
        </p>
        {signOutState === "failed" && (
          <p role="alert" className="m-0 text-body text-destructive">
            {t("auth.sign_out_failed")}
          </p>
        )}
        <SignInButton loading={signingOut} onClick={() => void leaveSession()}>
          {t("auth.sign_out")}
        </SignInButton>
      </SignInActions>
    </SignInLayout>
  );
}
