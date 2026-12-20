import { type RefObject, useLayoutEffect, useState } from "react";

import { Toast, ToastAction, ToastProvider, ToastTitle, ToastViewport } from "@darthcharles/greda";
import { createPortal } from "react-dom";

import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { editSlotLabel } from "./EditMealPicker";
import type { SlotChange } from "./slotChanges";
import type { ScheduledSlot } from "./slots";

export type WeekFeedback = {
  id: number;
} & (
  | {
      kind: "change";
      row: HTMLButtonElement;
      reverse: SlotChange;
      slot: ScheduledSlot;
      name: string;
      error?: unknown;
    }
  | { kind: "undone" | "stale" | "already_scheduled" | "impossible" }
);

export function WeekUndoToast({
  feedback,
  showUndo,
  hidden,
  locked,
  undoing,
  undo,
  dismiss,
  dock,
  hasDock,
}: {
  feedback?: WeekFeedback;
  showUndo: boolean;
  hidden: boolean;
  locked: boolean;
  undoing: boolean;
  undo: (change: Extract<WeekFeedback, { kind: "change" }>, action: HTMLButtonElement) => void;
  dismiss: (id: number) => void;
  dock: RefObject<HTMLDivElement>;
  hasDock: boolean;
}) {
  const { t } = useI18n();
  const [dockHeight, setDockHeight] = useState(0);

  useLayoutEffect(() => {
    const bar = dock.current;
    if (!bar) {
      setDockHeight(0);
      return;
    }

    const measure = () => setDockHeight(bar.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [dock, hasDock]);

  let message: string | undefined;
  if (feedback?.kind === "change") {
    message = feedback.error
      ? errorMessage(feedback.error)
      : t(feedback.reverse.kind === "swap" ? "menu.undo.swapped" : "menu.undo.replaced", {
          ...editSlotLabel({
            weekday: feedback.slot.day.weekday,
            meal_type: feedback.slot.slot.meal_type,
          }),
          name: feedback.name,
        });
  } else if (feedback) {
    message = t(`menu.undo.${feedback.kind}`);
  }

  return (
    <ToastProvider duration={Infinity}>
      {feedback && (
        <Toast
          key={feedback.id}
          open
          onOpenChange={(open) => {
            if (!open) dismiss(feedback.id);
          }}
        >
          <ToastTitle>{message}</ToastTitle>
          {feedback.kind === "change" && showUndo && (
            <ToastAction
              altText={t("menu.undo.action")}
              aria-disabled={locked || undefined}
              onClick={(event) => {
                event.preventDefault();
                if (!locked) undo(feedback, event.currentTarget);
              }}
            >
              {t(undoing ? "menu.undo.saving" : "menu.undo.action")}
            </ToastAction>
          )}
        </Toast>
      )}
      {/* Greda's viewport sets no left edge, so inside the page it starts after the page margin. */}
      {createPortal(
        <ToastViewport
          hidden={hidden || !feedback}
          label={t("menu.undo.notifications")}
          style={{ top: "auto", bottom: dockHeight }}
        />,
        document.body,
      )}
    </ToastProvider>
  );
}
