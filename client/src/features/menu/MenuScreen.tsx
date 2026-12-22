import { Button } from "@darthcharles/greda";
import { Link } from "react-router";

import { Notice } from "../../components/Notice";
import { SkeletonText } from "../../components/SkeletonText";
import { formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { FirstRecipePrompt } from "./FirstRecipePrompt";
import { HomeWeek } from "./HomeWeek";
import { calendarWeekDates, formatCompactMenuDateRange } from "./menuDates";
import { MenuShoppingAction } from "./MenuShoppingAction";
import { useHome } from "./queries";
import { useLocalDate } from "./useLocalDate";

export function MenuScreen() {
  const { t } = useI18n();
  const today = useLocalDate();
  const { data: home, isPending, isError, error, isFetching, refetch } = useHome(today);
  const menu = home?.current_menu;
  const pendingDates = isPending ? calendarWeekDates(today) : undefined;
  const browseSaved = (home?.has_menus || home?.has_meals) && (
    <Button
      asChild
      variant="outline"
      size="lg"
      className={home.has_meals ? undefined : "min-w-0 flex-1 whitespace-normal"}
    >
      <Link to="/saved-menus">
        {home.has_meals ? (
          t("menu.screen.browse_saved")
        ) : (
          <span className="min-w-24">{t("menu.screen.browse_saved")}</span>
        )}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-md pb-lg tablet:space-y-lg tablet:pb-xl">
      <header className="flex items-center justify-between gap-xs">
        <p className="sr-only" role="status">
          {isPending ? t("menu.screen.finding_menu") : ""}
        </p>
        <div className="min-w-0">
          <h2 className="m-0 text-title whitespace-nowrap">{t("menu.screen.this_week")}</h2>
          {home && (
            <p className="mt-2xs mb-0 text-caption text-muted">
              {formatCompactMenuDateRange(home.current_week, false)}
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
        {(menu || pendingDates) && (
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
      {home && !menu && (
        <section aria-labelledby="no-current-menu" className="space-y-xs">
          <h3 id="no-current-menu" className="m-0 text-title">
            {t("menu.screen.no_current_week")}
          </h3>
          {(home.has_menus || home.has_meals) && (
            <p className="m-0 text-body text-muted">{t("menu.home.plan_help")}</p>
          )}
          {home.has_meals ? browseSaved : <FirstRecipePrompt secondaryAction={browseSaved} />}
        </section>
      )}
    </div>
  );
}
