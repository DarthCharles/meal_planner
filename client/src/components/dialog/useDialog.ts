import type { ReactNode } from "react";
import { createContext, useContext } from "react";

type DialogText = string | (() => string);

export type DialogOptions = {
  title: DialogText;
  description?: DialogText;
  hideTitle?: boolean;
  eyebrow?: DialogText;
  onDismiss?: () => void;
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
} | null>(null);

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used within DialogProvider.");
  return context;
}
