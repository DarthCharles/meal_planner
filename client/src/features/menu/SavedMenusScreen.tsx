import { useLocation } from "react-router";

import type { Week } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { useI18n } from "../../i18n";
import { calendarWeekDates } from "./menuDates";
import { useHome, useMenuSummaries } from "./queries";
import { SavedLoadError } from "./SavedLoadError";
import { SavedWeek, SavedWeekLoading } from "./SavedWeek";
import { PastWeeks, PastWeeksLoading, WeekLinks } from "./SavedWeekGroups";
import { groupSavedWeeks, placeWeeks, type WeekPlacement } from "./savedWeeks";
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
  const hasMenus = home?.has_menus || !!menus?.length;
  const showArchiveColumn = !!(error || isPending || newestMonth);
  const currentId = home?.current_menu?.id ?? current?.id;
  const nextId = home?.next_week_menu_id ?? next?.id;
  const needsFirstRecipe = !!home && !planFailed && !hasMenus && !home.has_meals;
  const weeks = home
    ? { current: home.current_week, next: home.next_week }
    : loadingPlan
      ? { current: weekFrom(today), next: weekFrom(today, 7) }
      : undefined;
  // Until the saved weeks load, assume this week is planned, the usual case.
  const planned = {
    current: !!currentId || (!home && isPending),
    next: !!nextId || later.some(({ week_start }) => week_start === weeks?.next.week_start),
  };
  // Without Home, only a saved current week is known.
  const shownWeeks: (WeekPlacement & { week: Week })[] = weeks
    ? placeWeeks({
        today,
        currentPlanned: planned.current,
        nextPlanned: planned.next,
        needsFirstRecipe,
      }).map((placement) => ({ ...placement, week: weeks[placement.which] }))
    : current
      ? [{ which: "current", layout: "row", week: current }]
      : [];

  return (
    <section aria-labelledby="saved-menus-title" className="space-y-md pb-lg tablet:pb-xl">
      <header>
        <h2 id="saved-menus-title" className="m-0 text-title">
          {t("menu.saved.title")}
        </h2>
        <p role="status" className="sr-only">
          {loadingPlan ? t("menu.week_plan.loading") : ""}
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
              message={home ? "menu.week_plan.refresh_error" : "menu.week_plan.load_error"}
              fetching={fetchingPlan}
              retry={() => void refetchPlan()}
            />
          )}
          {shownWeeks.map(({ which, layout, week }) =>
            // A saved current week can be opened before Home loads.
            loadingPlan && !(which === "current" && currentId) ? (
              <SavedWeekLoading
                key={week.week_start}
                which={which}
                layout={layout}
                week={week}
                planned={planned[which]}
              />
            ) : (
              <SavedWeek
                key={week.week_start}
                which={which}
                layout={layout}
                week={week}
                menuId={which === "current" ? currentId : nextId}
                disabled={hasUnconfirmedData}
                needsFirstRecipe={needsFirstRecipe}
                savedMenusKey={savedMenusKey}
              />
            ),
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

function weekFrom(today: string, offset = 0) {
  const dates = calendarWeekDates(today, offset);
  return { week_start: dates[0], week_end: dates[6] };
}
