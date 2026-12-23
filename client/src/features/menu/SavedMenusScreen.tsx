import { Badge, Card, Skeleton } from "@darthcharles/greda";
import { useLocation } from "react-router";

import type { Week } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { calendarWeekDates, formatCompactMenuDateRange } from "./menuDates";
import { NextWeekCard, NextWeekCardLoading } from "./NextWeekCard";
import { useHome, useMenuSummaries } from "./queries";
import { SavedLoadError } from "./SavedLoadError";
import { PastWeeks, PastWeeksLoading, WeekLinks, WeekRow } from "./SavedWeekGroups";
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
  const currentDates = loadingPlan ? calendarWeekDates(today) : undefined;
  const nextDates = loadingPlan ? calendarWeekDates(today, 7) : undefined;
  const pendingNext = nextDates && { week_start: nextDates[0], week_end: nextDates[6] };

  return (
    <section aria-labelledby="saved-menus-title" className="space-y-md pb-lg tablet:pb-xl">
      <header>
        <h2 id="saved-menus-title" className="m-0 text-title">
          {t("menu.saved.title")}
        </h2>
        <p role="status" className="sr-only">
          {loadingPlan ? t("menu.next_week.loading") : ""}
        </p>
        <p role="status" className="sr-only">
          {isPending ? t("menu.saved.loading_saved") : ""}
        </p>
        {menus ? (
          <p className="mt-2xs mb-0 text-caption text-muted">
            {t("menu.saved.week_count", { count: menus.length })}
          </p>
        ) : (
          <div className="mt-2xs min-h-[1lh] text-caption">
            {isPending && <SkeletonText className="block w-2xl" />}
          </div>
        )}
      </header>
      <div className="grid items-start gap-lg wide:grid-cols-5 wide:gap-2xl">
        <div className="min-w-0 space-y-sm wide:sticky wide:top-lg wide:col-span-2">
          {planFailed && (
            <SavedLoadError
              error={planError}
              message={home ? "menu.next_week.refresh_error" : "menu.next_week.load_error"}
              fetching={fetchingPlan}
              retry={() => void refetchPlan()}
            />
          )}
          {pendingNext && (
            <NextWeekCardLoading
              week={pendingNext}
              planned={later.some(({ week_start }) => week_start === pendingNext.week_start)}
            />
          )}
          {home && (
            <NextWeekCard
              key={home.next_week.week_start}
              week={home.next_week}
              menuId={home.next_week_menu_id ?? next?.id}
              disabled={hasUnconfirmedData}
              needsFirstRecipe={!planFailed && !hasMenus && !home.has_meals}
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
          {currentDates && isPending && !currentWeek && (
            <CurrentWeek
              pending
              week={{ week_start: currentDates[0], week_end: currentDates[6] }}
              savedMenusKey={savedMenusKey}
            />
          )}
          {!loadingPlan && later.length > 0 && (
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
            {isPending && <PastWeeksLoading />}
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
  pending = false,
}: {
  week: Week;
  menuId?: string;
  savedMenusKey: string;
  pending?: boolean;
}) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="saved-current-week-title" aria-hidden={pending || undefined}>
      <Card className="border-secondary">
        <div className="p-xs">
          <WeekRow
            dates={
              pending ? (
                <SkeletonText className="block text-subtitle">
                  {formatCompactMenuDateRange(week, false)}
                </SkeletonText>
              ) : (
                <span className="text-subtitle">{formatCompactMenuDateRange(week, false)}</span>
              )
            }
            pending={pending}
            menuId={menuId}
            savedMenusKey={savedMenusKey}
            label={
              <h3 id="saved-current-week-title" className="m-0 text-label text-secondary">
                {t("menu.screen.this_week")}
              </h3>
            }
            status={
              pending ? (
                <div className="relative flex">
                  <Badge variant="default" className="invisible">
                    {t("menu.saved.current")}
                  </Badge>
                  <Skeleton className="absolute inset-x-0 inset-y-1/4" />
                </div>
              ) : menuId ? (
                <Badge variant="default">{t("menu.saved.current")}</Badge>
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
