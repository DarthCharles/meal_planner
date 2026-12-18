import type { ReactNode } from "react";

import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";

export function DialogError({ message }: { message: string }) {
  return (
    <p role="alert" className="m-0 text-body text-destructive">
      {message}
    </p>
  );
}

export function DialogActionRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-xs">{children}</div>;
}

export function DialogActions({
  close,
  action,
  pending,
  destructive,
  cancelLabel,
}: {
  close: () => void;
  action: string;
  pending: boolean;
  destructive?: boolean;
  cancelLabel?: string;
}) {
  const { t } = useI18n();
  return (
    <DialogActionRow>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={close}
        disabled={pending}
      >
        {cancelLabel ?? t("common.cancel")}
      </Button>
      <Button
        type="submit"
        variant={destructive ? "destructive" : "default"}
        className="h-auto min-h-11 whitespace-normal"
        disabled={pending}
      >
        {pending ? t("common.saving") : action}
      </Button>
    </DialogActionRow>
  );
}
