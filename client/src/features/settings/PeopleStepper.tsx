import { useEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { Minus, Plus } from "@darthcharles/greda/icons";

import { getSessionBlock } from "../../api";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { useUpdateSettings } from "./queries";

const saveDelay = 350;

export function PeopleStepper({ savedCount }: { savedCount: number }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<number>();
  const pending = useRef<{ value: number; timer: ReturnType<typeof setTimeout> }>();
  const { mutate: save, isPending, isSuccess, error, reset } = useUpdateSettings();
  const count = draft ?? savedCount;

  useEffect(() => {
    return () => {
      const change = pending.current;
      if (!change) return;

      clearTimeout(change.timer);
      pending.current = undefined;
      if (!getSessionBlock()) save(change.value);
    };
  }, [save]);

  function changeBy(step: number) {
    const next = (pending.current?.value ?? count) + step;
    if (isPending || next < 1 || next > 100) return;

    clearTimeout(pending.current?.timer);
    pending.current = undefined;
    reset();
    if (next === savedCount) {
      setDraft(undefined);
      return;
    }

    setDraft(next);
    const timer = setTimeout(() => {
      pending.current = undefined;
      save(next, { onSettled: () => setDraft(undefined) });
    }, saveDelay);
    pending.current = { value: next, timer };
  }

  return (
    <div className="border-t border-secondary px-md py-sm">
      <div className="flex items-center justify-between gap-sm">
        <div className="min-w-0">
          <p className="m-0 text-caption text-muted-foreground">{t("settings.people_label")}</p>
          <p className="m-0 font-heading text-2xl leading-tight font-normal" aria-live="polite">
            {t("settings.people", { count })}
          </p>
        </div>
        <div className="flex shrink-0 gap-xs">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="size-11 aria-disabled:opacity-65 disabled:cursor-default"
            aria-label={t("settings.decrease_people")}
            disabled={count <= 1}
            aria-disabled={isPending || undefined}
            onClick={() => changeBy(-1)}
          >
            <Minus aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="size-11 aria-disabled:opacity-65 disabled:cursor-default"
            aria-label={t("settings.increase_people")}
            disabled={count >= 100}
            aria-disabled={isPending || undefined}
            onClick={() => changeBy(1)}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-xs mb-0 text-caption text-destructive">
          {fieldErrorMessages(error).default_people_count ?? errorMessage(error)}
        </p>
      ) : (
        <p role="status" className="m-0 text-caption text-muted-foreground">
          {draft !== undefined || isPending
            ? t("common.saving")
            : isSuccess
              ? t("settings.saved")
              : null}
        </p>
      )}
    </div>
  );
}
