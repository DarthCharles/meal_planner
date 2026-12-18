import { useId, useLayoutEffect, useRef, useState } from "react";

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
  const { title, description, hideTitle, eyebrow, content, close, fullHeight, scrollBody, wide } =
    dialog;
  const { t } = useI18n();
  const descriptionId = useId();

  const [dismissalBlocked, setDismissalBlocked] = useState(false);
  const [titleOverride, setTitle] = useState<string>();
  const blockedRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const isNarrow = useMediaQuery("(width < 760px)");
  // Capture the layout on open so resizing keeps the content mounted.
  const [isDrawer] = useState(isNarrow);

  const Root = isDrawer ? Drawer : Dialog;
  const Content = isDrawer ? DrawerContent : DialogContent;
  const fullHeightDrawer = isDrawer && fullHeight;

  const titleText = titleOverride ?? (typeof title === "function" ? title() : title);
  const descriptionText = typeof description === "function" ? description() : description;
  const eyebrowText = typeof eyebrow === "function" ? eyebrow() : eyebrow;

  useLayoutEffect(() => {
    if (titleOverride !== undefined) titleRef.current?.focus({ preventScroll: true });
  }, [titleOverride]);

  function blockDismissal(blocked: boolean) {
    blockedRef.current = blocked;
    setDismissalBlocked(blocked);
  }

  return (
    <Root
      open
      onOpenChange={(open) => {
        if (!open && !blockedRef.current) onDismiss();
      }}
    >
      <Content
        aria-describedby={descriptionText ? descriptionId : undefined}
        aria-modal="true"
        data-dialog-instance={dialog.id}
        // Greda 3.1.1 always inserts a close button in DialogContent. The wrapper
        // keeps our localized close and feature controls outside this selector.
        className={`${isDrawer ? "gap-xs" : "overscroll-contain [&>button]:hidden"} ${scrollBody ? "flex flex-col overflow-y-hidden" : ""} ${wide ? "[--dialog-width:48rem]" : ""} ${wide && isDrawer ? "px-md tablet:px-lg" : ""}`}
        style={fullHeightDrawer ? { height: "100dvh", maxHeight: "100dvh" } : undefined}
        onEscapeKeyDown={(event) => {
          if (blockedRef.current) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (blockedRef.current) event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        {isDrawer && (
          <DrawerHandle
            onPointerDown={(event) => {
              if (blockedRef.current) event.preventDefault();
            }}
          />
        )}
        <div className={scrollBody ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0"}>
          <div className="mb-sm flex shrink-0 items-center justify-between gap-sm">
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
                    : "mb-0 break-words font-heading text-[27px] font-semibold leading-tight tracking-[-.04em] outline-none"
                }
              >
                {titleText}
              </DialogTitle>
            </div>
            <DialogClose asChild>
              <Button
                type="button"
                disabled={dismissalBlocked}
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-full"
                aria-label={t("common.close")}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </DialogClose>
          </div>
          {descriptionText && (
            <p id={descriptionId} className="mt-0 text-body">
              {descriptionText}
            </p>
          )}
          {content({ close, blockDismissal, setTitle })}
        </div>
      </Content>
    </Root>
  );
}
