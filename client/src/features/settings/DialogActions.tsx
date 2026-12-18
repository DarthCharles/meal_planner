import type { ComponentProps } from "react";

import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";

export function DialogError({ message }: { message: string }) {
  return (
    <p role="alert" className="m-0 text-caption text-destructive">
      {message}
    </p>
  );
}

export function SheetButton(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button className="h-auto min-h-12 w-full whitespace-normal wrap-anywhere" {...props} />;
}

export function DialogActions({
  close,
  action,
  pending,
  destructive,
}: {
  close: () => void;
  action: string;
  pending: boolean;
  destructive?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="grid gap-xs">
      <SheetButton
        type="submit"
        variant={destructive ? "destructive" : "default"}
        disabled={pending}
      >
        {pending ? t("common.saving") : action}
      </SheetButton>
      <SheetButton type="button" variant="ghost" onClick={close} disabled={pending}>
        {t("common.cancel")}
      </SheetButton>
    </div>
  );
}
