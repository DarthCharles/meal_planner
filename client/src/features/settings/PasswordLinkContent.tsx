import { useId, useLayoutEffect, useState } from "react";

import { Textarea } from "@darthcharles/greda";
import { Copy, Share } from "@darthcharles/greda/icons";

import { useI18n } from "../../i18n";
import { DialogError, SheetButton } from "./SheetParts";

export function PasswordLinkContent({
  link,
  name,
  email,
  close,
  setTitle,
}: {
  link: string;
  name: string | null;
  email: string | null;
  close: () => void;
  setTitle: (title: string) => void;
}) {
  const { t } = useI18n();
  const copyHintId = useId();
  const [feedback, setFeedback] = useState<"copied" | "copy_failed" | "share_failed">();
  const canShare = typeof navigator.share === "function";
  const recipient = name || email;
  const title = recipient
    ? t("settings.send_link_to", { name: recipient })
    : t("settings.send_link");
  const message = t("settings.link_message", { link });

  useLayoutEffect(() => setTitle(title), [setTitle, title]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setFeedback("copied");
    } catch {
      setFeedback("copy_failed");
    }
  }

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AbortError") setFeedback("share_failed");
    }
  }

  return (
    <div className="-mx-2xs grid min-h-0 min-w-0 flex-1 content-start gap-sm overflow-y-auto px-2xs py-2xs">
      {email && <p className="m-0 text-body wrap-anywhere">{email}</p>}
      <div className="grid gap-xs">
        <SheetButton
          type="button"
          variant={canShare ? "outline" : "default"}
          onClick={() => void copy()}
        >
          <Copy aria-hidden="true" />
          {t("settings.copy")}
        </SheetButton>
        {canShare && (
          <SheetButton type="button" onClick={() => void share()}>
            <Share aria-hidden="true" />
            {t("settings.share")}
          </SheetButton>
        )}
      </div>
      <p role="status" className="m-0 text-caption text-muted-foreground empty:sr-only">
        {feedback === "copied" ? t("settings.copied") : null}
      </p>
      {feedback === "share_failed" && <DialogError message={t("settings.share_failed")} />}
      {feedback === "copy_failed" && (
        <div className="grid gap-xs">
          <p id={copyHintId} role="alert" className="m-0 text-caption text-destructive">
            {t("settings.copy_failed")}
          </p>
          <Textarea
            aria-label={t("settings.link_message_label")}
            aria-describedby={copyHintId}
            className="w-full wrap-anywhere"
            readOnly
            rows={4}
            value={message}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      )}
      <div className="grid gap-xs">
        <p className="m-0 text-caption text-muted-foreground">{t("settings.link_warning")}</p>
        <SheetButton type="button" variant="ghost" onClick={close}>
          {t("settings.done")}
        </SheetButton>
      </div>
    </div>
  );
}
