import { useId, useState } from "react";

import { Button, Input, Label } from "@darthcharles/greda";
import { useForm } from "react-hook-form";

import type { HouseholdMember } from "@api/types";

import { isApiError } from "../../api";
import { closeEverySession, signOut } from "../../auth/signOut";
import type { DialogOptions } from "../../components/dialog/useDialog";
import { PreviewActions } from "../../components/PreviewActions";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { HouseholdNamePayload } from "../../types";
import type { LeaveConsequence } from "./household";
import { PasswordLinkContent } from "./PasswordLinkContent";
import {
  useDeleteAccount,
  useRemoveHouseholdMember,
  useRenameHousehold,
  useRenewMemberLink,
} from "./queries";
import { DialogError, SheetFormActions } from "./SheetParts";

type Controls = Parameters<DialogOptions["content"]>[0];

export function RenameHousehold({ name, close, blockDismissal }: Controls & { name: string }) {
  const { t } = useI18n();
  const id = useId();
  const { mutateAsync: rename, isPending, error, reset } = useRenameHousehold();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<HouseholdNamePayload>({
    defaultValues: { name },
  });
  const fieldError = errors.name?.message ?? fieldErrorMessages(error).name;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        if (isPending) return;
        blockDismissal(true);
        try {
          await rename({ name: values.name.trim() });
          close();
        } catch {
          // The mutation exposes the error in the form.
        } finally {
          blockDismissal(false);
        }
      })}
    >
      <div className="-mx-2xs grid min-h-0 flex-1 gap-xs overflow-y-auto px-2xs py-2xs">
        <Label htmlFor={id}>{t("settings.name")}</Label>
        <Input
          id={id}
          readOnly={isPending}
          aria-invalid={!!fieldError}
          aria-describedby={fieldError ? `${id}-error` : undefined}
          {...register("name", {
            validate: (value) => !!value.trim() || t("field_errors.blank"),
            onChange: () => reset(),
          })}
        />
        {fieldError && (
          <p id={`${id}-error`} role="alert" className="m-0 text-caption text-destructive">
            {fieldError}
          </p>
        )}
        {error && !fieldError && <DialogError message={errorMessage(error)} />}
      </div>
      <SheetFormActions close={close} action={t("settings.save")} pending={isPending} />
    </form>
  );
}

export function RenewMemberLink({
  member,
  close,
  blockDismissal,
  setTitle,
}: Controls & { member: HouseholdMember }) {
  const { t } = useI18n();
  const [link, setLink] = useState<string>();
  const { mutateAsync: renew, isPending, error } = useRenewMemberLink(setLink);

  if (link) {
    return (
      <PasswordLinkContent
        link={link}
        name={member.name}
        email={member.email}
        close={close}
        setTitle={setTitle}
      />
    );
  }
  return (
    <Confirmation
      close={close}
      blockDismissal={blockDismissal}
      description={t("settings.renew_description")}
      action={t("settings.make_link")}
      pending={isPending}
      error={error}
      unavailable={isApiError(error, "member_joined", "member_not_found")}
      onConfirm={async () => {
        await renew(member.id);
      }}
    />
  );
}

export function RemoveMember({
  member,
  close,
  blockDismissal,
}: Controls & { member: HouseholdMember }) {
  const { t } = useI18n();
  const { mutateAsync: remove, isPending, error } = useRemoveHouseholdMember();
  return (
    <Confirmation
      close={close}
      blockDismissal={blockDismissal}
      description={t("settings.remove_description")}
      action={t("settings.remove")}
      destructive
      pending={isPending}
      error={error}
      unavailable={isApiError(error, "member_not_found", "cannot_remove_self")}
      onConfirm={async () => {
        await remove(member.id);
        close();
      }}
    />
  );
}

export function AccountDeletion({
  kind,
  name,
  close,
  blockDismissal,
}: Controls & { kind: LeaveConsequence["kind"]; name: string }) {
  const { t } = useI18n();
  const { mutateAsync: deleteAccount, isPending, error } = useDeleteAccount();

  return (
    <Confirmation
      close={close}
      blockDismissal={blockDismissal}
      description={t(`settings.leave_confirmation.${kind}`, { name })}
      action={t("settings.delete_account")}
      destructive
      pending={isPending}
      error={error}
      errorText={isApiError(error) && error.status === 503 ? t("settings.leave_retry") : undefined}
      onConfirm={async () => {
        await deleteAccount();
        close();
        // The account is gone, so its data goes even if Auth0 cannot be reached.
        closeEverySession();
        await signOut();
      }}
    />
  );
}

function Confirmation({
  close,
  blockDismissal,
  description,
  action,
  destructive,
  pending,
  error,
  errorText,
  unavailable,
  onConfirm,
}: Pick<Controls, "close" | "blockDismissal"> & {
  description: string;
  action: string;
  destructive?: boolean;
  pending: boolean;
  error: Error | null;
  errorText?: string;
  unavailable?: boolean;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending || unavailable) return;
        blockDismissal(true);
        try {
          await onConfirm();
        } catch {
          // Each mutation exposes its error to this confirmation.
        } finally {
          blockDismissal(false);
        }
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <DialogError message={errorText ?? errorMessage(error)} />
        ) : (
          <p className="m-0 text-body wrap-anywhere">{description}</p>
        )}
      </div>
      {unavailable ? (
        <PreviewActions>
          <Button type="button" size="lg" onClick={close}>
            {t("common.close")}
          </Button>
        </PreviewActions>
      ) : (
        <SheetFormActions
          close={close}
          action={action}
          destructive={destructive}
          pending={pending}
        />
      )}
    </form>
  );
}
