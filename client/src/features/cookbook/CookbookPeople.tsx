import type { ReactNode, Ref } from "react";

import { Button, Skeleton } from "@darthcharles/greda";
import { Minus, Plus } from "@darthcharles/greda/icons";

import { useSignOut } from "../../auth/queries";
import { ActionBar } from "../../components/ActionBar";
import { LanguageLinks, textButtonClass } from "../../components/LanguageLinks";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { useSettings, useUpdateSettings } from "../settings/queries";

/** The onboarding's first step: how many people eat at home. */
export function CookbookPeople({
  heading,
  progress,
  stepBar,
  onNext,
}: {
  heading: Ref<HTMLHeadingElement>;
  progress: string;
  stepBar: ReactNode;
  onNext: () => void;
}) {
  const { t } = useI18n();
  const signOut = useSignOut();
  const { data: settings, error: loadError, isPending, isFetching, refetch } = useSettings();
  const { mutate: save, variables, error: saveError, isPending: saving } = useUpdateSettings();
  const count = (saving ? variables : undefined) ?? settings?.default_people_count;
  const saveMessage =
    saveError && (fieldErrorMessages(saveError).default_people_count ?? errorMessage(saveError));

  return (
    <>
      <CookbookAccount {...signOut} />
      {stepBar}
      <div className="flex grow flex-col wide:justify-center">
        <div className="flex flex-1 flex-col items-center justify-center py-xl text-center wide:flex-none wide:pb-0">
          <h2
            ref={heading}
            tabIndex={-1}
            id="cookbook-title"
            aria-describedby="cookbook-progress"
            className="m-0 text-title text-balance outline-none"
          >
            {t("cookbook.people")}
          </h2>
          <p id="cookbook-progress" role="status" className="sr-only">
            {progress}
          </p>
          <p className="mt-xs mb-0 text-body text-pretty text-muted">{t("cookbook.people_hint")}</p>
          <div className="mt-xl flex min-h-16 items-center">
            {count === undefined ? (
              <div role="status" aria-label={isPending ? t("cookbook.loading_people") : undefined}>
                {isPending && <Skeleton aria-hidden="true" className="h-16 w-48" />}
              </div>
            ) : (
              <div
                role="group"
                aria-labelledby="cookbook-title"
                className="flex items-center gap-lg"
              >
                <Button
                  size="icon-lg"
                  variant="outline"
                  aria-label={t("settings.decrease_people")}
                  aria-disabled={saving || count === 1}
                  onClick={() => {
                    if (!saving && count > 1) save(count - 1);
                  }}
                >
                  <Minus aria-hidden="true" />
                </Button>
                <span
                  className="min-w-[2ch] font-heading text-[4rem] leading-none font-semibold tabular-nums"
                  aria-live="polite"
                >
                  {count}
                </span>
                <Button
                  size="icon-lg"
                  variant="outline"
                  aria-label={t("settings.increase_people")}
                  aria-disabled={saving || count === 100}
                  onClick={() => {
                    if (!saving && count < 100) save(count + 1);
                  }}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
          {loadError && !settings && (
            <div className="mt-md grid justify-items-center gap-xs">
              <Notice>{errorMessage(loadError)}</Notice>
              <Button
                size="lg"
                variant="outline"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                {t("common.try_again")}
              </Button>
            </div>
          )}
          {saveMessage && (
            <div className="mt-md grid justify-items-center gap-xs">
              <Notice>{saveMessage}</Notice>
              <Button
                size="lg"
                variant="outline"
                onClick={() => variables !== undefined && save(variables)}
              >
                {t("common.try_again")}
              </Button>
            </div>
          )}
        </div>
        <ActionBar inlineFromWide>
          <div className="flex justify-end wide:justify-center">
            <Button
              size="lg"
              className="w-full min-w-0 whitespace-normal desktop:w-auto wide:min-w-60"
              // Leaving now would lose how signing out ends.
              disabled={!settings || saving || !!saveError || signOut.signingOut}
              onClick={onNext}
            >
              {t(saving ? "common.saving" : "cookbook.next")}
            </Button>
          </div>
        </ActionBar>
      </div>
    </>
  );
}

/** The header's language and sign-out, which the onboarding hides, for its first step. */
function CookbookAccount({ leave, signingOut, failed }: ReturnType<typeof useSignOut>) {
  const { t } = useI18n();

  return (
    <div className="mb-xs">
      <div className="flex items-center justify-between gap-xs">
        <LanguageLinks className="-ml-sm *:justify-start" />
        <button
          type="button"
          className={`${textButtonClass} -mr-sm`}
          disabled={signingOut}
          onClick={leave}
        >
          {t(signingOut ? "auth.signing_out" : "auth.sign_out")}
        </button>
      </div>
      {failed && (
        <p role="alert" className="m-0 text-right text-caption text-destructive">
          {t("auth.sign_out_failed")}
        </p>
      )}
    </div>
  );
}
