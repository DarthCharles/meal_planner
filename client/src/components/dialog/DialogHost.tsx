import { useEffect, useLayoutEffect, useRef, useState } from "react";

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

function scrollFocusedSearch(panel: HTMLElement, alignToTop: boolean) {
  const field = panel.ownerDocument.activeElement;
  if (!(field instanceof HTMLInputElement) || field.type !== "search" || !panel.contains(field))
    return;

  const scrollBody = field.closest<HTMLElement>("[data-dialog-scroll-body]") ?? panel;
  const bounds = scrollBody.getBoundingClientRect();
  const top = bounds.top + scrollBody.clientTop;
  const bottom = top + scrollBody.clientHeight;
  const input = field.getBoundingClientRect();

  // Scroll the panel directly so the weekly menu behind it stays in place.
  if (alignToTop) {
    const padding = parseFloat(getComputedStyle(scrollBody).paddingTop);
    scrollBody.scrollTop += input.top - top - padding;
  } else if (input.top < top) {
    scrollBody.scrollTop += input.top - top;
  } else if (input.bottom > bottom) {
    scrollBody.scrollTop += input.bottom - bottom;
  }
}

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
  const [dismissalBlocked, setDismissalBlocked] = useState(false);
  const blockedRef = useRef(false);
  function blockDismissal(blocked: boolean) {
    blockedRef.current = blocked;
    setDismissalBlocked(blocked);
  }
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isNarrow = useMediaQuery("(width < 760px)");
  // Capture the layout on open so resizing keeps the content mounted.
  const [isDrawer] = useState(isNarrow);
  const { title, hideTitle, eyebrow, content, close, fitVisualViewport, scrollBody } = dialog;
  const [visibleArea, setVisibleArea] = useState<{ top: number; height: number; bottom: number }>();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!fitVisualViewport || !viewport) return;

    function update() {
      if (!viewport) return;
      const layoutHeight = document.documentElement.clientHeight;
      const obscured = layoutHeight - viewport.height;
      // Ignore browser chrome, pinch zoom, and offsets that linger after keyboard dismissal.
      setVisibleArea(
        viewport.scale === 1 && obscured > 100
          ? {
              top: viewport.offsetTop,
              height: viewport.height,
              bottom: Math.max(0, obscured - viewport.offsetTop),
            }
          : undefined,
      );
    }

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [fitVisualViewport]);
  const visibleHeight = visibleArea?.height;
  const keyboardVisible = !!visibleArea;
  const compact = scrollBody && keyboardVisible;
  useLayoutEffect(() => {
    if (visibleHeight && panelRef.current) scrollFocusedSearch(panelRef.current, true);
  }, [visibleHeight]);
  const titleText = typeof title === "function" ? title() : title;
  const eyebrowText = typeof eyebrow === "function" ? eyebrow() : eyebrow;
  const Root = isDrawer ? Drawer : Dialog;
  const Content = isDrawer ? DrawerContent : DialogContent;

  return (
    <Root
      open
      onOpenChange={(open) => {
        if (!open && !blockedRef.current) onDismiss();
      }}
    >
      <Content
        ref={panelRef}
        aria-describedby={undefined}
        aria-modal="true"
        data-dialog-instance={dialog.id}
        // Greda 3.1.1 always inserts a close button in DialogContent. The wrapper
        // keeps our localized close and feature controls outside this selector.
        className={`${isDrawer ? "gap-xs" : "overscroll-contain [&>button]:hidden"} ${scrollBody ? "flex flex-col overflow-y-hidden" : ""} ${compact ? "p-sm" : ""}`}
        style={
          visibleArea && {
            maxHeight: `calc(${visibleArea.height}px - var(--space-md))`,
            ...(scrollBody ? { height: `calc(${visibleArea.height}px - var(--space-md))` } : {}),
            ...(isDrawer
              ? { bottom: visibleArea.bottom, paddingBottom: "var(--space-md)" }
              : { top: visibleArea.top + visibleArea.height / 2 }),
          }
        }
        onFocus={(event) => {
          if (fitVisualViewport) scrollFocusedSearch(event.currentTarget, !!visibleArea);
        }}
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
        {isDrawer && !compact && (
          <DrawerHandle
            onPointerDown={(event) => {
              if (blockedRef.current) event.preventDefault();
            }}
          />
        )}
        <div className={scrollBody ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0"}>
          <div
            className={`flex shrink-0 items-center justify-between gap-sm ${compact ? "mb-xs" : "mb-sm"}`}
          >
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
                    : `mb-0 break-words font-display font-semibold leading-tight tracking-[-.04em] outline-none ${compact ? "line-clamp-2 text-xl" : "text-[27px]"}`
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
          {content({ close, blockDismissal, keyboardVisible })}
        </div>
      </Content>
    </Root>
  );
}
