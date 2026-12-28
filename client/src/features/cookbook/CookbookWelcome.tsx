import type { ReactNode, Ref } from "react";

import { Button, Card, Skeleton } from "@darthcharles/greda";
import { Minus, Plus } from "@darthcharles/greda/icons";

import { ActionBar } from "../../components/ActionBar";
import { FlowerArt } from "../../components/FlowerArt";
import { Notice } from "../../components/Notice";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { useSettings, useUpdateSettings } from "../settings/queries";

export function CookbookWelcome({
  heading,
  progress,
  onStart,
  writeRecipe,
}: {
  heading: Ref<HTMLHeadingElement>;
  progress: string;
  onStart: () => void;
  writeRecipe: ReactNode;
}) {
  const { t } = useI18n();
  const { data: settings, error: loadError, isPending, isFetching, refetch } = useSettings();
  const { mutate: save, variables, error: saveError, isPending: saving } = useUpdateSettings();
  const count = (saving ? variables : undefined) ?? settings?.default_people_count;
  const saveMessage =
    saveError && (fieldErrorMessages(saveError).default_people_count ?? errorMessage(saveError));

  return (
    <section
      aria-labelledby="cookbook-title"
      className="mx-auto flex w-full max-w-[28rem] grow flex-col"
    >
      <header className="flex flex-1 flex-col items-center justify-center py-xl text-center">
        <FlowerArt petals="terracotta" className="mb-md size-28" />
        <h2
          ref={heading}
          tabIndex={-1}
          id="cookbook-title"
          aria-describedby="cookbook-progress"
          className="m-0 text-title text-balance outline-none"
        >
          {t("cookbook.welcome_title")}
        </h2>
        <p id="cookbook-progress" role="status" className="sr-only">
          {progress}
        </p>
        <p className="mt-xs mb-0 text-body text-pretty text-muted">
          {t("cookbook.welcome_description")}
        </p>
      </header>
      <div className="grid gap-xs pb-xl">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-xs px-md py-sm">
            <p id="cookbook-people" className="m-0 flex-1 text-body font-semibold">
              {t("cookbook.people")}
            </p>
            {count === undefined ? (
              <div role="status" aria-label={isPending ? t("cookbook.loading_people") : undefined}>
                {isPending && <Skeleton aria-hidden="true" className="h-2xl w-28" />}
              </div>
            ) : (
              <div
                role="group"
                aria-labelledby="cookbook-people"
                className="flex shrink-0 items-center gap-xs"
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
                  className="min-w-[2ch] text-center text-title tabular-nums"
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
        </Card>
        {loadError && !settings && (
          <>
            <Notice>{errorMessage(loadError)}</Notice>
            <Button
              size="lg"
              variant="outline"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {t("common.try_again")}
            </Button>
          </>
        )}
        {saveMessage && (
          <>
            <Notice>{saveMessage}</Notice>
            <Button
              size="lg"
              variant="outline"
              onClick={() => variables !== undefined && save(variables)}
            >
              {t("common.try_again")}
            </Button>
          </>
        )}
      </div>
      <div className="flex justify-center">{writeRecipe}</div>
      <ActionBar>
        <ResponsiveActions>
          <Button
            size="lg"
            className="min-w-0 whitespace-normal"
            disabled={!settings || saving || !!saveError}
            onClick={onStart}
          >
            {t(saving ? "common.saving" : "cookbook.start")}
          </Button>
        </ResponsiveActions>
      </ActionBar>
    </section>
  );
}
