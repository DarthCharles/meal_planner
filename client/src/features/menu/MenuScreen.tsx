import { useEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { Link, Navigate, useLocation } from "react-router";

import { ActionBar } from "../../components/ActionBar";
import { Notice } from "../../components/Notice";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { SkeletonText } from "../../components/SkeletonText";
import { formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { CookbookScreen } from "../cookbook/CookbookScreen";
import { HomeWeek } from "./HomeWeek";
import { calendarWeekDates, formatCompactMenuDateRange } from "./menuDates";
import { MenuShoppingAction } from "./MenuShoppingAction";
import { useHome } from "./queries";
import { useLocalDate } from "./useLocalDate";

export function MenuScreen() {
  const { t } = useI18n();
  const today = useLocalDate();
  const location = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const [onboardingStarted, setOnboardingStarted] = useState(false);
  const {
    data: home,
    isPending,
    isError,
    error,
    isFetching,
    hasUnconfirmedData,
    refetch,
  } = useHome(today);
  const menu = home?.current_menu;
  const pendingDates = isPending ? calendarWeekDates(today) : undefined;
  const showReady = !!menu && location.state?.cookbookMenuId === menu.id;

  useEffect(() => {
    if (location.state?.cookbookFinished) heading.current?.focus({ preventScroll: true });
  }, [location.key, location.state]);

  if (onboardingStarted || (home && !home.has_meals && !home.has_menus)) {
    return (
      <CookbookScreen
        home={home}
        onboarding={{
          started: onboardingStarted,
          start: () => setOnboardingStarted(true),
          finish: () => setOnboardingStarted(false),
        }}
        homeError={error}
        retryHome={() => void refetch()}
        refreshingHome={isFetching}
      />
    );
  }
  if (home && !home.has_meals && !menu && !hasUnconfirmedData) {
    return <Navigate to="/cookbook" replace />;
  }

  return (
    <div
      className={
        showReady
          ? "flex grow flex-col gap-md tablet:gap-lg"
          : "space-y-md pb-lg tablet:space-y-lg tablet:pb-xl"
      }
    >
      <header className="flex items-center justify-between gap-xs">
        <p className="sr-only" role="status">
          {isPending ? t("menu.screen.finding_menu") : ""}
        </p>
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="m-0 text-title outline-none">
            {t(showReady ? "cookbook.week_ready" : "menu.screen.this_week")}
          </h2>
          {home && (
            <p className="mt-2xs mb-0 text-caption text-muted">
              {showReady
                ? t("cookbook.week_details", {
                    dates: formatCompactMenuDateRange(home.current_week, false),
                    count: menu.people_count,
                  })
                : formatCompactMenuDateRange(home.current_week, false)}
            </p>
          )}
          {pendingDates && (
            <div className="mt-2xs text-caption">
              <SkeletonText className="w-fit">
                {formatCompactMenuDateRange(
                  {
                    week_start: pendingDates[0],
                    week_end: pendingDates[6],
                  },
                  false,
                )}
              </SkeletonText>
            </div>
          )}
        </div>
        {!showReady && (menu || pendingDates) && (
          <MenuShoppingAction
            destination={menu ? { menuId: menu.id, from: "/" } : undefined}
            className="shrink-0"
          />
        )}
      </header>
      {isError && (
        <div className="space-y-xs">
          <Notice>
            {errorMessage(error, home ? "menu.screen.refresh_error" : "menu.screen.load_error")}
          </Notice>
          <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {t(isFetching ? "menu.screen.retrying" : "common.try_again")}
          </Button>
        </div>
      )}
      {(menu || pendingDates) && (
        <HomeWeek
          key={`${today}:${menu?.id ?? "pending"}`}
          days={menu?.days}
          pendingDates={pendingDates}
          today={today}
          locale={formatLocale()}
        />
      )}
      {showReady && (
        <ActionBar>
          <ResponsiveActions>
            <Button asChild size="lg" className="min-w-0 whitespace-normal">
              <Link to={`/menus/${menu.id}/shopping-list`} state={{ from: "/" }}>
                {t("cookbook.view_shopping")}
              </Link>
            </Button>
          </ResponsiveActions>
        </ActionBar>
      )}
      {home?.has_meals && !menu && (
        <section aria-labelledby="no-current-menu" className="space-y-xs">
          <h3 id="no-current-menu" className="m-0 text-title">
            {t("menu.screen.no_current_week")}
          </h3>
          <p className="m-0 text-body text-muted">{t("menu.home.plan_help")}</p>
          <Button asChild variant="outline" size="lg">
            <Link to="/saved-menus">{t("menu.screen.browse_saved")}</Link>
          </Button>
        </section>
      )}
    </div>
  );
}
