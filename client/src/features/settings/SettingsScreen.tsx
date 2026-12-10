import { useId } from "react";

import { Button, Input, Label } from "@darthcharles/greda";
import { useForm } from "react-hook-form";

import type { Settings } from "@api/types";

import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { useSettings, useUpdateSettings } from "./queries";

export function SettingsScreen() {
  const { t } = useI18n();
  const { data: settings, error, isFetching, refetch } = useSettings();
  return (
    <section aria-labelledby="settings-title" className="max-w-prose pb-xl">
      <h2
        id="settings-title"
        className="mb-sm font-heading text-[32px] leading-tight font-semibold tracking-[-.04em]"
      >
        {t("settings.title")}
      </h2>
      {!settings && !error && <p role="status">{t("settings.loading")}</p>}
      {error && (
        <div className="mb-md grid justify-items-start gap-sm">
          <Notice>{errorMessage(error)}</Notice>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t("common.try_again")}
          </Button>
        </div>
      )}
      {settings && <SettingsForm settings={settings} />}
    </section>
  );
}

function SettingsForm({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const inputId = useId();
  const errorId = useId();
  const {
    register,
    handleSubmit,
    reset: resetForm,
    formState: { errors, isDirty },
  } = useForm({ defaultValues: { people: String(settings.default_people_count) } });
  const { mutate: save, isPending: saving, error, isSuccess, reset } = useUpdateSettings();
  const message = errors.people
    ? t("settings.people_invalid")
    : error
      ? (fieldErrorMessages(error).default_people_count ?? errorMessage(error))
      : undefined;
  return (
    <form
      noValidate
      className="grid justify-items-start gap-sm"
      onSubmit={handleSubmit(({ people }) => {
        if (saving) return;
        save(Number(people), {
          onSuccess: (saved) => resetForm({ people: String(saved.default_people_count) }),
        });
      })}
    >
      <Label htmlFor={inputId} className="text-label">
        {t("settings.people_label")}
      </Label>
      <p className="m-0 text-caption text-muted-foreground">{t("settings.people_help")}</p>
      <Input
        id={inputId}
        type="number"
        inputMode="numeric"
        min="1"
        max="100"
        step="1"
        className="h-11 w-28 text-body tabular-nums md:text-body"
        disabled={saving}
        {...register("people", {
          validate: (value) => /^\d+$/.test(value) && +value >= 1 && +value <= 100,
          onChange: () => reset(),
        })}
        aria-invalid={!!message}
        aria-describedby={message ? errorId : undefined}
      />
      {message && (
        <p id={errorId} role="alert" className="m-0 text-caption text-destructive">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-sm">
        <Button type="submit" className="min-h-11" disabled={saving}>
          {saving ? t("common.saving") : t("settings.save")}
        </Button>
        {isSuccess && !isDirty && (
          <p role="status" className="m-0 text-sm">
            {t("settings.saved")}
          </p>
        )}
      </div>
    </form>
  );
}
