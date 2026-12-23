import { type ReactNode, type Ref, useCallback, useLayoutEffect, useRef } from "react";

import { Badge, Button, Card, Skeleton } from "@darthcharles/greda";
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
import { WeekRow } from "./SavedWeekGroups";
import type { WeekPlacement } from "./savedWeeks";

/**
 * This week or next week, as a card that leads the screen or as a compact row.
 * Keyed by week, so planning can move focus from the button to the link that
 * replaces it, even when the layout changes.
 */
export function SavedWeek({
  which,
  layout,
  week,
  menuId,
  disabled,
  needsFirstRecipe,
  savedMenusKey,
}: WeekPlacement & {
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
  const lostFocus = useRef(false);
  const trackPlanButton = useCallback((button: HTMLButtonElement | null) => {
    // Check focus while the button is still in the DOM.
    if (!button && planButton.current && document.activeElement === planButton.current) {
      lostFocus.current = true;
    }
    planButton.current = button;
  }, []);

  // Focus taken from the button, by disabling or replacing it, goes back to its place.
  useLayoutEffect(() => {
    const button = planButton.current;
    if (button?.disabled && document.activeElement === button) lostFocus.current = true;
    if (!lostFocus.current || button?.disabled) return;
    lostFocus.current = false;
    if (document.activeElement === document.body || document.activeElement === button) {
      (openLink.current ?? button)?.focus({ preventScroll: true });
    }
  });

  const planLabel = t(
    which === "current" ? "menu.week_plan.plan_this" : "menu.week_plan.plan_next",
  );
  const planningLabel = t("menu.week_plan.planning");
  const planProps = {
    ref: trackPlanButton,
    "aria-busy": planning || undefined,
    "aria-disabled": planning || undefined,
    disabled: disabled && !planning,
    onClick: () => {
      if (!disabled && !planning) planWeek({ weekStart: week.week_start });
    },
  };
  const failure = planError && !menuId && (
    <div className="space-y-xs">
      <Notice>{errorMessage(planError)}</Notice>
      {isApiError(planError, "insufficient_meals") && (
        <Button asChild size="lg" variant="link">
          <Link to="/meals">{t("menu.week_plan.go_to_meals")}</Link>
        </Button>
      )}
    </div>
  );

  return (
    <WeekSection which={which}>
      <p role="status" className="sr-only">
        {menuId ? t("menu.week_plan.planned") : ""}
      </p>
      {layout === "row" ? (
        <div className="p-xs">
          <WeekRow
            label={<WeekTitle which={which} />}
            dates={<RowDates week={week} />}
            menuId={menuId}
            savedMenusKey={savedMenusKey}
            linkRef={openLink}
            status={
              menuId ? (
                <Badge variant={which === "current" ? "default" : "secondary"}>
                  {t(which === "current" ? "menu.saved.current" : "menu.week_plan.planned")}
                </Badge>
              ) : (
                <Button
                  variant="secondary"
                  aria-label={planning ? undefined : planLabel}
                  {...planProps}
                >
                  {planning ? planningLabel : t("menu.week_plan.plan")}
                </Button>
              )
            }
          />
          {failure && <div className="px-sm pb-xs">{failure}</div>}
        </div>
      ) : (
        <CardBody
          which={which}
          dates={
            <p className="mt-2xs mb-0 text-display">{formatCompactMenuDateRange(week, false)}</p>
          }
        >
          {menuId ? (
            <>
              <p aria-hidden="true" className="m-0 text-body text-muted">
                {t("menu.week_plan.planned")}
              </p>
              <CardActions menuId={menuId} savedMenusKey={savedMenusKey} openLink={openLink} />
            </>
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
              <p className="m-0 text-body text-muted">{t("menu.week_plan.plan_help")}</p>
              <Button size="lg" className="w-full" {...planProps}>
                {planning ? planningLabel : planLabel}
              </Button>
              {failure}
            </>
          )}
        </CardBody>
      )}
    </WeekSection>
  );
}

export function SavedWeekLoading({
  which,
  layout,
  week,
  planned,
}: WeekPlacement & { week: Week; planned: boolean }) {
  const { t } = useI18n();
  return (
    <WeekSection which={which} pending>
      {layout === "row" ? (
        <div className="p-xs">
          <WeekRow
            label={<WeekTitle which={which} />}
            dates={
              <SkeletonText className="block text-subtitle">
                {formatCompactMenuDateRange(week, false)}
              </SkeletonText>
            }
            pending={planned}
            status={
              planned ? (
                <div className="relative flex">
                  <Badge variant="default" className="invisible">
                    {t(which === "current" ? "menu.saved.current" : "menu.week_plan.planned")}
                  </Badge>
                  <Skeleton className="absolute inset-x-0 inset-y-1/4" />
                </div>
              ) : (
                <SkeletonButton variant="secondary">{t("menu.week_plan.plan")}</SkeletonButton>
              )
            }
          />
        </div>
      ) : (
        <CardBody
          which={which}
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
              {t(planned ? "menu.week_plan.planned" : "menu.week_plan.plan_help")}
            </SkeletonText>
          </div>
          {planned ? (
            <CardActions />
          ) : (
            <SkeletonButton size="lg" className="w-full">
              {t(which === "current" ? "menu.week_plan.plan_this" : "menu.week_plan.plan_next")}
            </SkeletonButton>
          )}
        </CardBody>
      )}
    </WeekSection>
  );
}

function WeekSection({
  which,
  pending = false,
  children,
}: {
  which: WeekPlacement["which"];
  pending?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`saved-${which}-week-title`} aria-hidden={pending || undefined}>
      <Card className="border-secondary">{children}</Card>
    </section>
  );
}

function WeekTitle({ which }: { which: WeekPlacement["which"] }) {
  const { t } = useI18n();
  return (
    <h3 id={`saved-${which}-week-title`} className="m-0 text-label text-secondary">
      {t(which === "current" ? "menu.screen.this_week" : "menu.week_plan.next_week")}
    </h3>
  );
}

function RowDates({ week }: { week: Week }) {
  return <span className="text-subtitle">{formatCompactMenuDateRange(week, false)}</span>;
}

function CardBody({
  which,
  dates,
  children,
}: {
  which: WeekPlacement["which"];
  dates: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-sm p-md tablet:p-lg">
      <div>
        <WeekTitle which={which} />
        {dates}
      </div>
      {children}
    </div>
  );
}

function CardActions({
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
            {t("menu.week_plan.open")}
          </Link>
        </Button>
      ) : (
        <SkeletonButton size="lg" className="min-w-0 flex-1">
          {t("menu.week_plan.open")}
        </SkeletonButton>
      )}
    </div>
  );
}
