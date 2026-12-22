import { useEffect } from "react";

import { type BlockerFunction, useBlocker } from "react-router";

import { getSessionBlock } from "../../api";
import { useI18n } from "../../i18n";

/**
 * Asks before unsaved input is lost: on a navigation that `leaves` it, and on
 * closing or reloading the page.
 */
export function useDiscardGuard(isDirty: () => boolean, leaves: BlockerFunction) {
  const { t } = useI18n();
  const blocker = useBlocker((change) => isDirty() && leaves(change));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(t("editor.discard"))) blocker.proceed();
    else blocker.reset();
  }, [blocker, t]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty() && !getSessionBlock()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [isDirty]);
}
