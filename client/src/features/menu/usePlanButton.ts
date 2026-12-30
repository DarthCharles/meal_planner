import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

import { isApiError } from "../../api";
import { usePlanningWeek, usePlanWeek } from "./queries";

/** `menu_exists` is not a failure to report: the refresh shows the menu someone else planned. */
const reportable = (error: Error | null) =>
  error && !isApiError(error, "menu_exists") ? error : null;

/**
 * A button that plans a week. `error` comes from the latest attempt for the week anywhere in
 * the app, and `ownError` only from this button. Focus taken from the button, by disabling or
 * removing it, goes to `replacement` once there is one, and otherwise back to the button.
 */
export function usePlanButton({
  weekStart,
  disabled,
  replacement,
}: {
  weekStart: string;
  disabled: boolean;
  replacement?: RefObject<HTMLElement>;
}) {
  const { mutate: planWeek, error: ownError, isIdle } = usePlanWeek();
  const { isPending: planning, error } = usePlanningWeek(weekStart);

  const planButton = useRef<HTMLButtonElement | null>(null);
  const lostFocus = useRef(false);
  const trackPlanButton = useCallback((button: HTMLButtonElement | null) => {
    // Check focus while the button is still in the DOM.
    if (!button && planButton.current && document.activeElement === planButton.current) {
      lostFocus.current = true;
    }
    planButton.current = button;
  }, []);

  useLayoutEffect(() => {
    const button = planButton.current;
    if (button?.disabled && document.activeElement === button) lostFocus.current = true;
    if (!lostFocus.current || button?.disabled) return;
    lostFocus.current = false;
    if (document.activeElement === document.body || document.activeElement === button) {
      (replacement?.current ?? button)?.focus({ preventScroll: true });
    }
  });

  return {
    planning,
    attempted: !isIdle,
    error: reportable(error),
    ownError: reportable(ownError),
    buttonProps: {
      ref: trackPlanButton,
      "aria-busy": planning || undefined,
      "aria-disabled": planning || undefined,
      disabled: disabled && !planning,
      onClick: () => {
        if (!disabled && !planning) planWeek({ weekStart });
      },
    },
  };
}
