import type { ReactNode } from "react";
import { createContext, useContext } from "react";

type DialogText = string | (() => string);
/** A component keeps a title current while the dialog stays open. */
type DialogTitleContent = ReactNode | (() => string);

export type DialogOptions = {
  title: DialogTitleContent;
  description?: DialogText;
  hideTitle?: boolean;
  eyebrow?: DialogText;
  onDismiss?: () => void;
  /**
   * Asked instead of closing when the user dismisses the dialog, which then stays
   * open until its owner closes it.
   */
  onDismissRequest?: () => void;
  returnFocus?: HTMLElement | null;
  fallbackFocus?: HTMLElement | null;
  restoreScroll?: boolean;
  fullHeight?: boolean;
  fixedHeight?: boolean;
  scrollBody?: boolean;
  wide?: boolean;
  content: (controls: {
    close: () => void;
    blockDismissal: (blocked: boolean) => void;
    setTitle: (title: string) => void;
  }) => ReactNode;
};

export type DialogInstance = DialogOptions & {
  id: number;
  close: () => void;
  opener: HTMLElement | null;
  scrollPosition?: { left: number; top: number };
};

export const DialogContext = createContext<{
  openDialog: (options: DialogOptions) => void;
  pushDialog: (options: DialogOptions) => void;
  closeDialog: () => void;
  /**
   * Focuses the element now if no dialog is open; otherwise when the last one
   * has closed, instead of its opener. Returns a cancel function.
   */
  focusWhenClosed: (element: HTMLElement) => () => void;
} | null>(null);

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used within DialogProvider.");
  return context;
}
