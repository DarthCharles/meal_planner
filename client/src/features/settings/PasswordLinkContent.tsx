import { useEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { Copy, Share } from "@darthcharles/greda/icons";

import { useI18n } from "../../i18n";
import { DialogActionRow } from "./DialogActions";

export function PasswordLinkContent({ link, close }: { link: string; close: () => void }) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const [feedback, setFeedback] = useState<"copied" | "copy_failed" | "share_failed">();
  const canShare = typeof navigator.share === "function";

  useEffect(() => heading.current?.focus(), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback("copied");
    } catch {
      setFeedback("copy_failed");
    }
  }

  async function share() {
    try {
      await navigator.share({ url: link });
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AbortError") setFeedback("share_failed");
    }
  }

  return (
    <div className="grid gap-sm">
      <h3
        ref={heading}
        tabIndex={-1}
        className="m-0 font-heading text-lg leading-tight font-normal outline-none"
      >
        {t("settings.password_link")}
      </h3>
      <p className="m-0 text-body font-medium">{t("settings.link_warning")}</p>
      <p className="m-0 text-body wrap-anywhere select-all text-muted-foreground">{link}</p>
      <ol className="m-0 list-decimal space-y-2xs ps-lg text-body">
        <li>{t("settings.link_steps.open")}</li>
        <li>{t("settings.link_steps.choose")}</li>
        <li>{t("settings.link_steps.sign_in")}</li>
      </ol>
      <DialogActionRow>
        <Button type="button" variant="outline" className="min-h-11" onClick={close}>
          {t("settings.done")}
        </Button>
        <Button
          type="button"
          variant={canShare ? "outline" : "default"}
          className="min-h-11"
          onClick={() => void copy()}
        >
          <Copy aria-hidden="true" />
          {t("settings.copy")}
        </Button>
        {canShare && (
          <Button type="button" className="min-h-11" onClick={() => void share()}>
            <Share aria-hidden="true" />
            {t("settings.share")}
          </Button>
        )}
      </DialogActionRow>
      <p role="status" className="m-0 text-caption text-muted-foreground">
        {feedback && t(`settings.${feedback}`)}
      </p>
    </div>
  );
}
