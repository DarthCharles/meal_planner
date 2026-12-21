import { Button, Card, Skeleton } from "@darthcharles/greda";
import { ShoppingBasket } from "@darthcharles/greda/icons";
import { Link } from "react-router";

import { Notice } from "../../components/Notice";
import { formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { FirstRecipePrompt } from "./FirstRecipePrompt";
import { HomeWeek } from "./HomeWeek";
import { formatCompactMenuDateRange } from "./menuDates";
import { useHome } from "./queries";
import { useLocalDate } from "./useLocalDate";

export function MenuScreen() {
  const { t } = useI18n();
  const today = useLocalDate();
  const { data: home, isPending, isError, error, isFetching, refetch } = useHome(today);
  const menu = home?.current_menu;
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
        <div className="min-w-0">
          <h2 className="m-0 text-title whitespace-nowrap">{t("menu.screen.this_week")}</h2>
          {home && (
            <p className="mt-2xs mb-0 text-caption text-muted">
              {formatCompactMenuDateRange(home.current_week, false)}
            </p>
          )}
        </div>
        {menu && (
          <Button asChild variant="outline" className="shrink-0">
            <Link
              to={`/menus/${menu.id}/shopping-list`}
              state={{ from: "/" }}
              aria-label={t("shopping_list.title")}
            >
              <ShoppingBasket aria-hidden="true" />
              <span className="min-[375px]:hidden">{t("menu.home.shopping_short")}</span>
              <span className="hidden min-[375px]:inline">{t("shopping_list.title")}</span>
            </Link>
          </Button>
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
      {isPending && <HomeSkeleton />}
      {menu && (
        <HomeWeek
          key={`${today}:${menu.id}`}
          days={menu.days}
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

function HomeSkeleton() {
  const { t } = useI18n();

  return (
    <div className="space-y-md">
      <p className="sr-only" role="status">
        {t("menu.screen.finding_menu")}
      </p>
      <div className="grid h-2xl grid-cols-7 gap-2xs" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} />
        ))}
      </div>
      <Card className="border-secondary" aria-hidden="true">
        <div className="flex flex-col gap-xs px-xl pt-md pb-xs wide:flex-row wide:items-end">
          <Skeleton className="h-xl w-3xl" />
          <Skeleton className="h-sm w-1/3" />
        </div>
        <div
          className="divide-y px-md pb-xs *:border-secondary
            wide:grid wide:grid-cols-3 wide:divide-x wide:divide-y-0"
        >
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center justify-between gap-xs px-md py-xs">
              <div className="grid w-2/3 gap-2xs">
                <Skeleton className="h-sm w-1/2" />
                <Skeleton className="h-lg" />
              </div>
              <Skeleton className="size-xs" />
            </div>
          ))}
        </div>
      </Card>
      <Card className="border-secondary" aria-hidden="true">
        <div
          className="divide-y px-xs *:border-secondary
            wide:grid wide:grid-cols-3 wide:divide-x wide:divide-y-0 wide:px-md wide:py-md"
        >
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-start gap-xs py-xs ps-lg wide:block wide:px-md">
              <Skeleton className="h-lg w-xl wide:mb-xs" />
              <div className="grid min-w-0 flex-1 gap-xs px-md wide:px-0">
                {[0, 1, 2].map((slot) => (
                  <Skeleton key={slot} className="h-sm" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="flex items-center justify-between px-xl" aria-hidden="true">
        <Skeleton className="h-sm w-1/2" />
        <Skeleton className="size-xs" />
      </div>
    </div>
  );
}
