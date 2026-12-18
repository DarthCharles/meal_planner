import { useId, useRef, useState } from "react";

import { Input, Label } from "@darthcharles/greda";
import { useForm, useWatch } from "react-hook-form";

import type { HouseholdMember } from "@api/types";

import { isApiError } from "../../api";
import type { DialogOptions } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { InviteMemberPayload } from "../../types";
import { DialogActions, DialogError } from "./DialogActions";
import { PasswordLinkContent } from "./PasswordLinkContent";
import { useInviteMember } from "./queries";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function InviteMember({
  close,
  blockDismissal,
  setTitle,
}: Parameters<DialogOptions["content"]>[0]) {
  const { t } = useI18n();
  const id = useId();
  const submitting = useRef(false);
  const [link, setLink] = useState<{ url: string; member: HouseholdMember }>();
  const {
    mutateAsync: invite,
    error,
    isPending,
  } = useInviteMember((url, member) => setLink({ url, member }));
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteMemberPayload>({ defaultValues: { name: "", email: "" } });
  const [nameInput, emailInput] = useWatch({ control, name: ["name", "email"] });
  const name = nameInput.trim();
  const email = emailInput.trim();
  const action = !emailPattern.test(email)
    ? t("settings.add_member_action")
    : name
      ? t("settings.add_named_email", { name, email })
      : t("settings.add_email", { email });
  const pending = isPending || isSubmitting;
  const serverFields = fieldErrorMessages(error);
  const fieldFailure = isApiError(error, "email_taken") || serverFields.name || serverFields.email;

  if (link) {
    return (
      <PasswordLinkContent
        link={link.url}
        name={link.member.name}
        email={link.member.email}
        close={close}
        setTitle={setTitle}
      />
    );
  }

  return (
    <form
      noValidate
      className="grid min-w-0 gap-sm"
      onSubmit={handleSubmit(async (values) => {
        if (submitting.current) return;
        submitting.current = true;
        blockDismissal(true);
        try {
          await invite({ name: values.name.trim(), email: values.email.trim() });
        } catch (failure) {
          const fields = fieldErrorMessages(failure);
          const emailError = isApiError(failure, "email_taken")
            ? errorMessage(failure)
            : fields.email;
          if (fields.name) setError("name", { message: fields.name }, { shouldFocus: true });
          if (emailError) {
            setError("email", { message: emailError }, { shouldFocus: !fields.name });
          }
        } finally {
          submitting.current = false;
          blockDismissal(false);
        }
      })}
    >
      <div className="grid gap-xs">
        <Label htmlFor={`${id}-name`} className="text-label">
          {t("settings.name")}
        </Label>
        <Input
          id={`${id}-name`}
          className="h-11 text-body md:text-body"
          readOnly={pending}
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
          readOnly={pending}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? `${id}-email-error` : undefined}
          {...register("email", {
            validate: (value) => {
              const address = value.trim();
              if (!address) return t("field_errors.blank");
              return emailPattern.test(address) || t("settings.invalid_email");
            },
          })}
        />
        {errors.email && (
          <p id={`${id}-email-error`} role="alert" className="m-0 text-caption text-destructive">
            {errors.email.message}
          </p>
        )}
      </div>
      {error && !fieldFailure && <DialogError message={errorMessage(error)} />}
      <DialogActions close={close} action={action} pending={pending} />
    </form>
  );
}
