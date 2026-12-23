import { type ReactNode, type Ref, useCallback, useLayoutEffect, useRef } from "react";

import { Button, Card } from "@darthcharles/greda";
import { Link } from "react-router";

import type { Week } from "@api/types";

import { isApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { SkeletonButton } from "../../components/SkeletonButton";
import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useMealDialog } from "../meals/useMealDialog";
import { formatCompactMenuDateRange } from "./menuDates";
import { MenuShoppingAction } from "./MenuShoppingAction";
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
  const { openCreateMeal } = useMealDialog();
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
    <NextWeekCardLayout
      dates={<p className="mt-2xs mb-0 text-display">{formatCompactMenuDateRange(week, false)}</p>}
    >
      <p role="status" className={menuId ? "m-0 text-body text-muted" : "sr-only"}>
        {menuId ? t("menu.next_week.planned") : ""}
      </p>
      {menuId ? (
        <NextWeekActions menuId={menuId} savedMenusKey={savedMenusKey} openLink={openLink} />
      ) : needsFirstRecipe ? (
        <>
          <p className="m-0 text-body text-muted">{t("meals.first_recipe.text")}</p>
          <Button
            size="lg"
            className="w-full"
            onClick={({ currentTarget }) => openCreateMeal(currentTarget)}
          >
            {t("meals.first_recipe.add")}
          </Button>
        </>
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
    </NextWeekCardLayout>
  );
}

function NextWeekCardLayout({
  dates,
  children,
  pending = false,
}: {
  dates: ReactNode;
  children: ReactNode;
  pending?: boolean;
}) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="next-week-title" aria-hidden={pending || undefined}>
      <Card className="border-secondary">
        <div className="grid gap-sm p-md tablet:p-lg">
          <div>
            <h3 id="next-week-title" className="m-0 text-label text-secondary">
              {t("menu.next_week.title")}
            </h3>
            {dates}
          </div>
          {children}
        </div>
      </Card>
    </section>
  );
}

function NextWeekActions({
  menuId,
  savedMenusKey,
  openLink,
}: {
  menuId?: string;
  savedMenusKey?: string;
  openLink?: Ref<HTMLAnchorElement>;
}) {
  const { t } = useI18n();
  return (
    <div className="flex gap-xs">
      <MenuShoppingAction
        destination={menuId ? { menuId, from: "/saved-menus", savedMenusKey } : undefined}
        size="lg"
        className="min-w-0 flex-1"
      />
      {menuId ? (
        <Button asChild size="lg" className="min-w-0 flex-1">
          <Link ref={openLink} to={`/menus/${menuId}`} state={{ savedMenusKey }}>
            {t("menu.next_week.open")}
          </Link>
        </Button>
      ) : (
        <SkeletonButton size="lg" className="min-w-0 flex-1">
          {t("menu.next_week.open")}
        </SkeletonButton>
      )}
    </div>
  );
}

export function NextWeekCardLoading({ week, planned }: { week: Week; planned: boolean }) {
  const { t } = useI18n();
  return (
    <NextWeekCardLayout
      pending
      dates={
        <div className="mt-2xs text-display">
          <SkeletonText className="block w-fit">
            {formatCompactMenuDateRange(week, false)}
          </SkeletonText>
        </div>
      }
    >
      <div className="text-body">
        <SkeletonText className="block w-fit">
          {t(planned ? "menu.next_week.planned" : "menu.next_week.plan_help")}
        </SkeletonText>
      </div>
      {planned ? (
        <NextWeekActions />
      ) : (
        <SkeletonButton size="lg" className="w-full">
          {t("menu.next_week.plan")}
        </SkeletonButton>
      )}
    </NextWeekCardLayout>
  );
}
