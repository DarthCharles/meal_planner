import { Badge, Card, Skeleton } from "@darthcharles/greda";
import { useLocation } from "react-router";

import type { Week } from "@api/types";

import { useI18n } from "../../i18n";
import { formatCompactMenuDateRange } from "./menuDates";
import { NextWeekCard } from "./NextWeekCard";
import { useHome, useMenuSummaries } from "./queries";
import { SavedLoadError } from "./SavedLoadError";
import { PastWeeks, WeekLinks, WeekRow } from "./SavedWeekGroups";
import { groupSavedWeeks } from "./savedWeeks";
import { useLocalDate } from "./useLocalDate";
import { useSavedMenusScroll } from "./useSavedMenusScroll";

export function SavedMenusScreen() {
  const { t } = useI18n();
  const today = useLocalDate();
  const location = useLocation();
  const { data: menus, isPending, error, isFetching, refetch } = useMenuSummaries();
  const {
    data: home,
    isPending: loadingPlan,
    isError: planFailed,
    error: planError,
    isFetching: fetchingPlan,
    hasUnconfirmedData,
    refetch: refetchPlan,
  } = useHome(today);
  const { current, next, later, years, newestMonth } = groupSavedWeeks(
    menus ?? [],
    today,
    home?.next_week,
  );
  const savedMenusKey = useSavedMenusScroll(location, !isPending && !loadingPlan);
  const currentWeek = home?.current_week ?? current;
  const hasMenus = home?.has_menus || !!menus?.length;
  const showArchiveColumn = !!(error || isPending || newestMonth);

  return (
    <section aria-labelledby="saved-menus-title" className="space-y-md pb-lg tablet:pb-xl">
      <header>
        <h2 id="saved-menus-title" className="m-0 text-title">
          {t("menu.saved.title")}
        </h2>
        {menus && (
          <p className="mt-2xs mb-0 text-caption text-muted">
            {t("menu.saved.week_count", { count: menus.length })}
          </p>
        )}
      </header>
      <div
        className={
          showArchiveColumn ? "grid items-start gap-lg wide:grid-cols-5 wide:gap-2xl" : undefined
        }
      >
        <div
          className={`min-w-0 space-y-sm ${showArchiveColumn ? "wide:sticky wide:top-lg wide:col-span-2" : ""}`}
        >
          {planFailed && (
            <SavedLoadError
              error={planError}
              message={home ? "menu.next_week.refresh_error" : "menu.next_week.load_error"}
              fetching={fetchingPlan}
              retry={() => void refetchPlan()}
            />
          )}
          {loadingPlan && <SavedSkeleton plan showCurrent={!(currentWeek && hasMenus)} />}
          {home && (
            <NextWeekCard
              key={home.next_week.week_start}
              week={home.next_week}
              menuId={home.next_week_menu_id ?? next?.id}
              disabled={hasUnconfirmedData}
              needsFirstRecipe={!hasMenus && !home.has_meals}
              savedMenusKey={savedMenusKey}
            />
          )}
          {currentWeek && hasMenus && (
            <CurrentWeek
              week={currentWeek}
              menuId={home?.current_menu?.id ?? current?.id}
              savedMenusKey={savedMenusKey}
            />
          )}
          {later.length > 0 && (
            <section aria-labelledby="later-weeks-title" className="grid gap-xs">
              <h3 id="later-weeks-title" className="m-0 text-subtitle">
                {t(home ? "menu.saved.later_weeks" : "menu.saved.upcoming_weeks")}
              </h3>
              <WeekLinks weeks={later} savedMenusKey={savedMenusKey} includeYear />
            </section>
          )}
        </div>
        {showArchiveColumn && (
          <div className="min-w-0 space-y-sm wide:col-span-3">
            {error && (
              <SavedLoadError
                error={error}
                message={menus ? "menu.saved.refresh_error" : "menu.saved.load_error"}
                fetching={isFetching}
                retry={() => void refetch()}
              />
            )}
            {isPending && <SavedSkeleton />}
            {newestMonth && (
              <PastWeeks
                years={years}
                today={today}
                newestMonth={newestMonth}
                savedMenusKey={savedMenusKey}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function CurrentWeek({
  week,
  menuId,
  savedMenusKey,
}: {
  week: Week;
  menuId?: string;
  savedMenusKey: string;
}) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="saved-current-week-title">
      <Card className="border-secondary">
        <div className="p-xs">
          <WeekRow
            dates={<span className="text-subtitle">{formatCompactMenuDateRange(week, false)}</span>}
            menuId={menuId}
            savedMenusKey={savedMenusKey}
            label={
              <h3 id="saved-current-week-title" className="m-0 text-label text-secondary">
                {t("menu.screen.this_week")}
              </h3>
            }
            status={
              menuId ? (
                <Badge variant="secondary">{t("menu.saved.current")}</Badge>
              ) : (
                <span className="text-caption text-muted">{t("menu.saved.not_planned")}</span>
              )
            }
          />
        </div>
      </Card>
    </section>
  );
}

function SavedSkeleton({
  plan = false,
  showCurrent = false,
}: {
  plan?: boolean;
  showCurrent?: boolean;
}) {
  const { t } = useI18n();

  return (
    <div role="status">
      <p className="sr-only">{t(plan ? "menu.next_week.loading" : "menu.saved.loading_saved")}</p>
      <div aria-hidden="true" className="space-y-sm">
        {plan && (
          <Card className="border-secondary">
            <div className="space-y-xs p-md">
              <Skeleton className="h-sm w-3xl" />
              <Skeleton className="h-xl w-2/3" />
              <Skeleton className="h-md w-full" />
              <Skeleton className="h-2xl w-1/2" />
            </div>
          </Card>
        )}
        {showCurrent && (
          <Card className="border-secondary">
            <div className="space-y-xs p-md">
              <Skeleton className="h-sm w-1/2" />
              <Skeleton className="h-md w-2/3" />
            </div>
          </Card>
        )}
        {!plan && (
          <div className="divide-y *:border-secondary">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex h-2xl items-center px-md">
                <Skeleton className="h-md w-1/2" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
