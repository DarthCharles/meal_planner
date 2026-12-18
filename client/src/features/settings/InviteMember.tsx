import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { Input, Label } from "@darthcharles/greda";
import { useForm } from "react-hook-form";

import { isApiError } from "../../api";
import type { DialogOptions } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { InviteMemberPayload } from "../../types";
import { DialogActions, DialogError } from "./DialogActions";
import { PasswordLinkContent } from "./PasswordLinkContent";
import { useInviteMember } from "./queries";

export function InviteMember({ close, blockDismissal }: Parameters<DialogOptions["content"]>[0]) {
  const { t } = useI18n();
  const id = useId();
  const confirmation = useRef<HTMLHeadingElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [settling, setSettling] = useState(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>();
  const [link, setLink] = useState<string>();
  const { mutateAsync: invite, error, isPending, reset } = useInviteMember(setLink);
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<InviteMemberPayload>({ defaultValues: { name: "", email: "" } });

  useEffect(() => {
    if (confirming) confirmation.current?.focus();
    else if (errors.name || errors.email) setFocus(errors.name ? "name" : "email");
  }, [confirming, errors.name, errors.email, setFocus]);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  function moveToStep(confirmationStep: boolean) {
    clearTimeout(settleTimer.current);
    setSettling(true);
    setConfirming(confirmationStep);
    // The drawer puts successive actions under the same touch position.
    settleTimer.current = setTimeout(() => setSettling(false), 400);
  }

  function dismissStep() {
    if (settling) return;
    if (confirming) moveToStep(false);
    else close();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (settling) {
      event.preventDefault();
      return;
    }
    void submit(event);
  }

  const submit = handleSubmit(async ({ name, email }) => {
    if (!confirming) {
      reset();
      moveToStep(true);
      return;
    }
    if (isPending) return;
    blockDismissal(true);
    try {
      await invite({ name: name.trim(), email: email.trim() });
    } catch (error) {
      const fields = fieldErrorMessages(error);
      const emailError = isApiError(error, "email_taken") ? errorMessage(error) : fields.email;
      if (fields.name || emailError) {
        if (fields.name) setError("name", { message: fields.name });
        if (emailError) setError("email", { message: emailError });
        moveToStep(false);
        reset();
      }
    } finally {
      blockDismissal(false);
    }
  });

  if (link) return <PasswordLinkContent link={link} close={close} />;
  return (
    <form noValidate className="grid gap-sm" onSubmit={onSubmit}>
      {confirming ? (
        <>
          <h3
            ref={confirmation}
            tabIndex={-1}
            className="m-0 font-heading text-lg leading-tight font-normal outline-none"
          >
            {t("settings.confirm_email")}
          </h3>
          <p className="m-0 text-body text-muted-foreground">
            {t("settings.confirm_email_description")}
          </p>
          <p className="m-0 text-body font-medium wrap-anywhere">{getValues("email").trim()}</p>
          {error && <DialogError message={errorMessage(error)} />}
          <fieldset aria-disabled={settling || undefined} className="m-0 min-w-0 border-0 p-0">
            <DialogActions
              close={dismissStep}
              cancelLabel={t("settings.back")}
              action={error ? t("common.try_again") : t("settings.create_invitation")}
              pending={isPending}
            />
          </fieldset>
        </>
      ) : (
        <>
          <div className="grid gap-xs">
            <Label htmlFor={`${id}-name`} className="text-label">
              {t("settings.name")}
            </Label>
            <Input
              id={`${id}-name`}
              className="h-11 text-body md:text-body"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? `${id}-name-error` : undefined}
              {...register("name", {
                validate: (value) => !!value.trim() || t("field_errors.blank"),
              })}
            />
            {errors.name && (
              <p id={`${id}-name-error`} role="alert" className="m-0 text-caption text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>
          <div className="grid gap-xs">
            <Label htmlFor={`${id}-email`} className="text-label">
              {t("settings.email")}
            </Label>
            <Input
              id={`${id}-email`}
              type="email"
              autoCapitalize="none"
              spellCheck={false}
              className="h-11 text-body md:text-body"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? `${id}-email-error` : undefined}
              {...register("email", {
                validate: (value) => {
                  const email = value.trim();
                  if (!email) return t("field_errors.blank");
                  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || t("settings.invalid_email");
                },
              })}
            />
            {errors.email && (
              <p
                id={`${id}-email-error`}
                role="alert"
                className="m-0 text-caption text-destructive"
              >
                {errors.email.message}
              </p>
            )}
          </div>
          <fieldset aria-disabled={settling || undefined} className="m-0 min-w-0 border-0 p-0">
            <DialogActions close={dismissStep} action={t("settings.continue")} pending={false} />
          </fieldset>
        </>
      )}
    </form>
  );
}
