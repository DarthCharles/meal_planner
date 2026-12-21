import { useCallback, useLayoutEffect, useRef } from "react";

import { Button, Card } from "@darthcharles/greda";
import { ShoppingBasket } from "@darthcharles/greda/icons";
import { Link } from "react-router";

import type { Week } from "@api/types";

import { isApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { FirstRecipePrompt } from "./FirstRecipePrompt";
import { formatCompactMenuDateRange } from "./menuDates";
import { usePlanningWeek, usePlanWeek } from "./queries";

export function NextWeekCard({
  week,
  menuId,
  disabled,
  needsFirstRecipe,
  savedMenusKey,
}: {
  week: Week;
  menuId?: string;
  disabled: boolean;
  needsFirstRecipe: boolean;
  savedMenusKey: string;
}) {
  const { t } = useI18n();
  const { mutate: planWeek } = usePlanWeek();
  const { isPending: planning, error } = usePlanningWeek(week.week_start);
  const planError = error && !isApiError(error, "menu_exists") ? error : null;

  const planButton = useRef<HTMLButtonElement | null>(null);
  const openLink = useRef<HTMLAnchorElement>(null);
  const moveFocus = useRef(false);
  const trackPlanButton = useCallback((button: HTMLButtonElement | null) => {
    // Check focus while the button is still in the DOM.
    if (!button && planButton.current && document.activeElement !== planButton.current) {
      moveFocus.current = false;
    }
    planButton.current = button;
  }, []);

  useLayoutEffect(() => {
    if (planError) moveFocus.current = false;
    if (menuId && moveFocus.current) {
      moveFocus.current = false;
      if (document.activeElement === document.body) {
        openLink.current?.focus({ preventScroll: true });
      }
    }
  }, [menuId, planError]);

  return (
    <section aria-labelledby="next-week-title">
      <Card className="border-secondary">
        <div className="grid gap-sm p-md tablet:p-lg">
          <div>
            <h3 id="next-week-title" className="m-0 text-label text-secondary">
              {t("menu.next_week.title")}
            </h3>
            <p className="mt-2xs mb-0 text-display">{formatCompactMenuDateRange(week, false)}</p>
          </div>
          <p role="status" className={menuId ? "m-0 text-body text-muted" : "sr-only"}>
            {menuId ? t("menu.next_week.planned") : ""}
          </p>
          {menuId ? (
            <div className="flex gap-xs">
              <Button asChild size="lg" variant="outline" className="min-w-0 flex-1">
                <Link
                  to={`/menus/${menuId}/shopping-list`}
                  state={{ from: "/saved-menus", savedMenusKey }}
                  aria-label={t("shopping_list.title")}
                >
                  <ShoppingBasket aria-hidden="true" />
                  <span className="min-[375px]:hidden">{t("menu.home.shopping_short")}</span>
                  <span className="hidden min-[375px]:inline">{t("shopping_list.title")}</span>
                </Link>
              </Button>
              <Button asChild size="lg" className="min-w-0 flex-1">
                <Link ref={openLink} to={`/menus/${menuId}`} state={{ savedMenusKey }}>
                  {t("menu.next_week.open")}
                </Link>
              </Button>
            </div>
          ) : needsFirstRecipe ? (
            <FirstRecipePrompt />
          ) : (
            <>
              <p className="m-0 text-body text-muted">{t("menu.next_week.plan_help")}</p>
              <Button
                size="lg"
                className="w-full"
                ref={trackPlanButton}
                aria-busy={planning || undefined}
                aria-disabled={planning || undefined}
                disabled={disabled && !planning}
                onClick={({ currentTarget }) => {
                  if (disabled || planning) return;
                  moveFocus.current = document.activeElement === currentTarget;
                  planWeek({ weekStart: week.week_start });
                }}
              >
                {t(planning ? "menu.next_week.planning" : "menu.next_week.plan")}
              </Button>
              {planError && (
                <div className="space-y-xs">
                  <Notice>{errorMessage(planError)}</Notice>
                  {isApiError(planError, "insufficient_meals") && (
                    <Button asChild size="lg" variant="link">
                      <Link to="/meals">{t("menu.next_week.go_to_meals")}</Link>
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Card>
    </section>
  );
}
