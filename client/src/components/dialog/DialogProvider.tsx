import type { ReactNode } from "react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { DialogHost } from "./DialogHost";
import type { DialogInstance, DialogOptions } from "./useDialog";
import { DialogContext } from "./useDialog";

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialogs, setDialogs] = useState<DialogInstance[]>([]);
  const nextId = useRef(0);
  const activeDialog = useRef<DialogInstance>();
  const topDialog = dialogs[dialogs.length - 1];

  useLayoutEffect(() => {
    activeDialog.current = topDialog;
    return () => {
      activeDialog.current = undefined;
    };
  }, [topDialog]);

  function restoreFocus({ id, opener, fallbackFocus, scrollPosition }: DialogInstance) {
    const target = opener?.isConnected ? opener : fallbackFocus;
    if (!target?.isConnected) return;
    const active = activeDialog.current;
    if (active?.id === id) return;

    // Greda restores focus after unmount. A replacement or route change may
    // already own focus by then, but a stacked dialog can return to its parent.
    if (active) {
      if (!target.closest(`[data-dialog-instance="${active.id}"]`)) return;
    } else {
      const { activeElement, body } = target.ownerDocument;
      if (activeElement !== body && activeElement !== target) return;
    }
    target.focus({ preventScroll: target === opener });
    if (scrollPosition) window.scrollTo({ ...scrollPosition, behavior: "instant" });
  }

  const closeDialog = useCallback(() => setDialogs((current) => current.slice(0, -1)), []);
  const showDialog = useCallback((options: DialogOptions, push: boolean) => {
    const id = ++nextId.current;
    const scrollPosition = options.restoreScroll
      ? { left: window.scrollX, top: window.scrollY }
      : undefined;
    const focusedElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Async callbacks can close only the active instance that created them.
    const close = () =>
      setDialogs((current) =>
        current[current.length - 1]?.id === id ? current.slice(0, -1) : current,
      );
    setDialogs((current) => {
      const instance = {
        ...options,
        id,
        close,
        scrollPosition,
        opener:
          options.returnFocus ?? (push ? focusedElement : (current[0]?.opener ?? focusedElement)),
      };
      return push ? [...current, instance] : [instance];
    });
  }, []);
  const openDialog = useCallback(
    (options: DialogOptions) => showDialog(options, false),
    [showDialog],
  );
  const pushDialog = useCallback(
    (options: DialogOptions) => showDialog(options, true),
    [showDialog],
  );
  const actions = useMemo(
    () => ({ openDialog, pushDialog, closeDialog }),
    [openDialog, pushDialog, closeDialog],
  );
  return (
    <DialogContext.Provider value={actions}>
      {children}
      {dialogs.map((dialog) => (
        <DialogHost
          key={dialog.id}
          dialog={dialog}
          onDismiss={() => {
            if (activeDialog.current?.id !== dialog.id) return;
            if (dialog.onDismissRequest) return dialog.onDismissRequest();
            dialog.close();
            dialog.onDismiss?.();
          }}
          onRestoreFocus={() => restoreFocus(dialog)}
        />
      ))}
    </DialogContext.Provider>
  );
}
