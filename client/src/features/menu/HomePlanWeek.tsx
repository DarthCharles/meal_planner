import { type RefObject, useRef } from "react";

import { Button, Card, DateStrip, DateStripItem } from "@darthcharles/greda";
import { Link } from "react-router";

import type { Week } from "@api/types";

import { isApiError } from "../../api";
import { Notice } from "../../components/Notice";
import { formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { calendarDate, calendarWeekDates } from "./menuDates";
import { usePlanButton } from "./usePlanButton";

/**
 * Plans this week from Home. It stays mounted once the week has a menu, to move focus to the
 * week's heading and announce the result. Keyed by week. Only attempts made here report their
 * failure, so one from Saved Menus or an earlier visit does not show up.
 */
export function HomePlanWeek({
  week,
  today,
  planned,
  hasRecipes,
  stale,
  disabled,
  heading,
}: {
  week: Week;
  today: string;
  planned: boolean;
  hasRecipes: boolean;
  /** Whether Home failed to refresh, so planning is not offered. */
  stale: boolean;
  disabled: boolean;
  heading: RefObject<HTMLHeadingElement>;
}) {
  const { t } = useI18n();
  const mealsLink = useRef<HTMLAnchorElement>(null);
  const unplanned = hasRecipes && !planned;
  const offered = unplanned && !stale;
  const { planning, attempted, ownError, buttonProps } = usePlanButton({
    weekStart: week.week_start,
    disabled,
    // Too few recipes replaces the button with the link to add more.
    replacement: offered ? mealsLink : heading,
  });
  const shortage =
    unplanned && isApiError(ownError, "insufficient_meals") ? errorMessage(ownError) : undefined;
  const line = shortage ?? (offered ? t("menu.home.plan_help") : undefined);

  return (
    <>
      <p role="status" className="sr-only">
        {attempted && planned ? t("menu.week_plan.planned") : shortage}
      </p>
      {unplanned && (
        <>
          <WeekDates week={week} today={today} />
          <section aria-labelledby="no-current-menu">
            <Card className="border-secondary">
              <div
                className="flex flex-col gap-lg p-lg text-center tablet:p-xl wide:flex-row
                  wide:items-center wide:justify-between wide:gap-xl wide:text-left"
              >
                <div className="flex min-w-0 flex-col items-center gap-2xs wide:items-start">
                  <h3 id="no-current-menu" className="m-0 text-subtitle text-balance">
                    {t(shortage ? "menu.home.need_recipes" : "menu.screen.no_current_week")}
                  </h3>
                  {line && (
                    <p className="m-0 max-w-[32rem] text-body text-pretty text-muted">{line}</p>
                  )}
                  {offered && ownError && !shortage && (
                    <div className="mt-xs">
                      <Notice>{errorMessage(ownError)}</Notice>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-xs wide:shrink-0 wide:flex-row">
                  {shortage ? (
                    <Button key="meals" asChild size="lg">
                      <Link ref={mealsLink} to="/meals">
                        {t("menu.week_plan.go_to_meals")}
                      </Link>
                    </Button>
                  ) : (
                    offered && (
                      <Button key="plan" size="lg" {...buttonProps}>
                        {t(planning ? "menu.week_plan.planning" : "menu.week_plan.plan_this")}
                      </Button>
                    )
                  )}
                  <Button asChild variant="outline" size="lg">
                    <Link to="/saved-menus">{t("menu.screen.browse_saved")}</Link>
                  </Button>
                </div>
              </div>
            </Card>
          </section>
        </>
      )}
    </>
  );
}

/** The days of a week without a menu, in Home's ribbon as a list: there is nothing to choose. */
function WeekDates({ week, today }: { week: Week; today: string }) {
  const { t } = useI18n();
  const locale = formatLocale();
  const longDate = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <DateStrip mode="navigate" role="list" aria-label={t("menu.screen.this_week")} locale={locale}>
      {calendarWeekDates(week.week_start).map((date) => (
        <DateStripItem
          key={date}
          asChild
          date={date}
          current={date === today}
          today={date === today}
          muted={date < today}
        >
          <span role="listitem">
            <span className="sr-only">{longDate.format(calendarDate(date))}</span>
          </span>
        </DateStripItem>
      ))}
    </DateStrip>
  );
}
