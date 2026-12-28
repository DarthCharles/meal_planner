import type { ComponentProps } from "react";

import { Button } from "@darthcharles/greda";

import { PreviewActions } from "../../components/PreviewActions";
import { useI18n } from "../../i18n";

export function DialogError({ message }: { message: string }) {
  return (
    <p role="alert" className="m-0 text-caption text-destructive">
      {message}
    </p>
  );
}

export function SheetButton(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button className="h-auto w-full whitespace-normal wrap-anywhere" {...props} />;
}

/** A sheet form's bottom bar: Cancel beside the button that submits the form. */
export function SheetFormActions({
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
    <PreviewActions>
      <Button type="button" variant="outline" size="lg" onClick={close} disabled={pending}>
        {t("common.cancel")}
      </Button>
      <Button
        type="submit"
        size="lg"
        variant={destructive ? "destructive" : "default"}
        loading={pending}
      >
        {pending ? t("common.saving") : action}
      </Button>
    </PreviewActions>
  );
}
