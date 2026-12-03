import type { ReactNode } from "react";
import { createContext, useContext } from "react";

type DialogText = string | (() => string);

export type DialogOptions = {
  title: DialogText;
  hideTitle?: boolean;
  eyebrow?: DialogText;
  onDismiss?: () => void;
  returnFocus?: HTMLElement | null;
  restoreScroll?: boolean;
  fitVisualViewport?: boolean;
  fullHeight?: boolean;
  scrollBody?: boolean;
  content: (controls: {
    close: () => void;
    blockDismissal: (blocked: boolean) => void;
    keyboardVisible: boolean;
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
} | null>(null);

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used within DialogProvider.");
  return context;
}
