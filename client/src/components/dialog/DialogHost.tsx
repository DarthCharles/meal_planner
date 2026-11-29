import { useRef, useState } from "react";

import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  Drawer,
  DrawerContent,
  DrawerHandle,
} from "@darthcharles/greda";
import { X } from "@darthcharles/greda/icons";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useI18n } from "../../i18n";
import type { DialogInstance } from "./useDialog";

export function DialogHost({
  dialog,
  onDismiss,
  onRestoreFocus,
}: {
  dialog: DialogInstance;
  onDismiss: () => void;
  onRestoreFocus: () => void;
}) {
  const { t } = useI18n();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isNarrow = useMediaQuery("(width < 760px)");
  // Capture the layout on open so resizing keeps the content mounted.
  const [isDrawer] = useState(isNarrow);
  const { title, hideTitle, eyebrow, content, close } = dialog;
  const titleText = typeof title === "function" ? title() : title;
  const eyebrowText = typeof eyebrow === "function" ? eyebrow() : eyebrow;
  const Root = isDrawer ? Drawer : Dialog;
  const Content = isDrawer ? DrawerContent : DialogContent;

  return (
    <Root
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <Content
        aria-describedby={undefined}
        aria-modal="true"
        data-dialog-instance={dialog.id}
        // Greda 3.1.1 always inserts a close button in DialogContent. The wrapper
        // keeps our localized close and feature controls outside this selector.
        className={isDrawer ? "gap-xs" : "overscroll-contain [&>button]:hidden"}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        {isDrawer && <DrawerHandle />}
        <div className="min-w-0">
          <div className="mb-sm flex items-center justify-between gap-sm">
            <div className="min-w-0 flex-1">
              {eyebrowText && (
                <p className="mb-2xs text-[10px] font-bold tracking-[.13em] text-muted-foreground uppercase">
                  {eyebrowText}
                </p>
              )}
              <DialogTitle
                ref={titleRef}
                tabIndex={-1}
                className={
                  hideTitle
                    ? "sr-only"
                    : "mb-0 break-words font-display text-[27px] font-semibold leading-tight tracking-[-.04em] outline-none"
                }
              >
                {titleText}
              </DialogTitle>
            </div>
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-full"
                aria-label={t("common.close")}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </DialogClose>
          </div>
          {content({ close })}
        </div>
      </Content>
    </Root>
  );
}
