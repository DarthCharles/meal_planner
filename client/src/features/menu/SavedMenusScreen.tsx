import { useLayoutEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeft, CalendarDays, ShoppingBasket } from "@darthcharles/greda/icons";
import { Link, useLocation } from "react-router";

import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useMealDialog } from "../meals/useMealDialog";
import { FirstRecipePrompt } from "./FirstRecipePrompt";
import { formatCompactMenuDateRange, formatMenuDateRange, menuPeriod } from "./menuDates";
import { MenuView } from "./MenuView";
import { NextWeekPlan } from "./NextWeekPlan";
import { useHome, useMenu, useMenuEditStatus, useMenuSummaries, usePlanWeek } from "./queries";
import { useLocalDate } from "./useLocalDate";

export function SavedMenusScreen() {
  const { t } = useI18n();
  const {
    data: savedMenus = [],
    isPending: loading,
    error,
    refetch,
    isFetching,
  } = useMenuSummaries();
  const { openMeal } = useMealDialog();
  const location = useLocation();
  const [selectedId, setSelectedId] = useState<string | null>(
    location.state?.selectedMenuId ?? null,
  );
  const [showWeekPicker, setShowWeekPicker] = useState(false);
  const changeWeek = useRef<HTMLButtonElement>(null);
  const backToMenu = useRef<HTMLButtonElement>(null);
  const restoreWeekPickerFocus = useRef(false);
  const weekHeading = useRef<HTMLHeadingElement>(null);
  const weekToFocus = useRef<string>();
  const today = useLocalDate();
  const {
    data: home,
    isPending: loadingPlan,
    isFetching: fetchingPlan,
    isError: planLoadFailed,
    error: planLoadError,
    refetch: refetchPlan,
  } = useHome(today);
  const { mutate: planWeek, isPending: generating, error: generationError } = usePlanWeek();
  const needsFirstRecipe =
    !!home && !home.has_meals && !home.current_menu && !home.next_week_menu_id;
  const showEmptyList = !loading && !error && savedMenus.length === 0;
  const emptyStateLayout = showEmptyList
    ? "rounded-xl border border-secondary bg-card p-lg"
    : "mb-lg";
  const selected = savedMenus.find((menu) => menu.id === selectedId) ?? savedMenus[0];
  const {
    data: menu,
    isPending: loadingMenu,
    error: menuError,
    refetch: refetchMenu,
    isFetching: fetchingMenu,
    fetchStatus: menuFetchStatus,
  } = useMenu(selected?.id);
  const { isSaving, isRegenerating, showMissingMenuNotice, setMissingMenuId } = useMenuEditStatus(
    selected?.id,
  );
  const shoppingListLink = selected && (
    <Button asChild>
      <Link to={`/menus/${selected.id}/shopping-list`} state={{ from: "/saved-menus" }}>
        <ShoppingBasket aria-hidden="true" />
        {t("shopping_list.title")}
      </Link>
    </Button>
  );

  useLayoutEffect(() => {
    if (showWeekPicker) {
      backToMenu.current?.focus();
    } else if (weekToFocus.current && selected?.id === weekToFocus.current) {
      weekHeading.current?.focus();
      weekToFocus.current = undefined;
    } else if (restoreWeekPickerFocus.current) {
      changeWeek.current?.focus();
      restoreWeekPickerFocus.current = false;
    }
  }, [selected?.id, showWeekPicker]);

  function closeWeekPicker() {
    restoreWeekPickerFocus.current = true;
    setShowWeekPicker(false);
  }

  function viewNextWeek(menuId: string) {
    if (selected?.id === menuId && !showWeekPicker) {
      weekHeading.current?.focus();
      return;
    }
    weekToFocus.current = menuId;
    setSelectedId(menuId);
    setShowWeekPicker(false);
  }

  function generateNextWeek() {
    if (!home) return;
    if (selected) setSelectedId(selected.id);
    const menuId = home.next_week_menu_id;
    planWeek(menuId ? { menuId, today } : { weekStart: home.next_week.week_start });
  }

  return (
    <section aria-labelledby="saved-menus-title" className="pb-lg tablet:pb-xl">
      <header className={showWeekPicker && selected ? "hidden desktop:block" : undefined}>
        <p className="mb-xs hidden text-[10px] font-bold tracking-[.13em] text-muted-foreground uppercase desktop:block">
          {t("common.weekly_table")}
        </p>
        <h2
          id="saved-menus-title"
          className="mb-sm font-heading text-[32px] font-semibold tracking-[-.04em]"
        >
          {t("navigation.saved_menus")}
        </h2>
        <p className="mb-lg hidden text-sm text-muted-foreground desktop:block">
          {t("menu.saved.saved_intro")}
        </p>
      </header>
      {showMissingMenuNotice && (
        <div className="mb-md">
          <Notice>{t("menu.edit.menu_not_found")}</Notice>
        </div>
      )}
      {error && (
        <div className="mb-lg space-y-sm">
          <Notice>{errorMessage(error)}</Notice>
          <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {t("common.try_again")}
          </Button>
        </div>
      )}
      <div className={showWeekPicker ? "hidden desktop:block" : undefined}>
        {planLoadFailed && (
          <div className="mb-md space-y-xs">
            <Notice>
              {errorMessage(
                planLoadError,
                home ? "menu.next_week.refresh_error" : "menu.next_week.load_error",
              )}
            </Notice>
            <Button variant="outline" disabled={fetchingPlan} onClick={() => void refetchPlan()}>
              {t(fetchingPlan ? "menu.screen.retrying" : "common.try_again")}
            </Button>
          </div>
        )}
        {loadingPlan && <p role="status">{t("menu.next_week.loading")}</p>}
        {home && !needsFirstRecipe && (
          <div className="mb-lg">
            <NextWeekPlan
              week={home.next_week}
              savedMenuId={home.next_week_menu_id}
              disabled={fetchingPlan || planLoadFailed}
              onViewMenu={viewNextWeek}
              generateMenu={generateNextWeek}
              generating={generating}
              error={generationError}
            />
          </div>
        )}
      </div>
      {loading && <p role="status">{t("menu.saved.loading_saved")}</p>}
      {(showEmptyList || needsFirstRecipe) && (
        <div
          className={showWeekPicker ? `hidden desktop:block ${emptyStateLayout}` : emptyStateLayout}
        >
          {showEmptyList && (
            <h3 className="mb-xs font-heading text-xl font-semibold">{t("menu.saved.no_saved")}</h3>
          )}
          {needsFirstRecipe ? (
            <div className="space-y-xs">
              <FirstRecipePrompt />
            </div>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">{t("menu.saved.saved_help")}</p>
          )}
        </div>
      )}
      {!!savedMenus.length && (
        <div className="grid min-w-0 gap-lg desktop:grid-cols-[260px_minmax(0,1fr)]">
          <div
            id="saved-week-picker"
            className={`min-w-0 desktop:block ${showWeekPicker ? "" : "hidden"}`}
          >
            {showWeekPicker && (
              <div className="mb-sm desktop:hidden">
                <Button ref={backToMenu} variant="link" className="mb-xs" onClick={closeWeekPicker}>
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  {t("menu.saved.back_to_menu")}
                </Button>
                <h2 className="m-0 font-heading text-[32px] font-semibold tracking-[-.04em]">
                  {t("menu.saved.change_week")}
                </h2>
              </div>
            )}
            <nav aria-label={t("menu.saved.saved_weeks")} className="flex flex-col gap-xs">
              {savedMenus.map((menu) => (
                <Button
                  key={menu.id}
                  variant={selected?.id === menu.id ? "secondary" : "outline"}
                  aria-current={selected?.id === menu.id ? "true" : undefined}
                  onClick={() => {
                    setSelectedId(menu.id);
                    if (showWeekPicker) closeWeekPicker();
                  }}
                  className="h-auto flex-col items-start whitespace-normal text-left"
                >
                  <span>{formatMenuDateRange(menu)}</span>
                  <span className="text-xs text-muted-foreground">{menuPeriod(menu, today)}</span>
                </Button>
              ))}
            </nav>
          </div>
          {selected && (
            <section
              aria-labelledby="saved-menu-title"
              className={`min-w-0 ${showWeekPicker ? "hidden desktop:block" : ""}`}
            >
              <div className="@container mb-sm grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-xs desktop:mb-md desktop:block">
                <div className="min-w-0 space-y-3xs">
                  <p className="m-0 text-caption text-muted-foreground">
                    {menuPeriod(selected, today, "header")}
                  </p>
                  <h3
                    id="saved-menu-title"
                    ref={weekHeading}
                    tabIndex={-1}
                    className="m-0 font-heading text-xl leading-tight font-semibold tracking-[-.03em] desktop:text-2xl"
                  >
                    {formatCompactMenuDateRange(selected)}
                  </h3>
                </div>
                <Button
                  ref={changeWeek}
                  variant="outline"
                  aria-label={t("menu.saved.change_week")}
                  aria-controls="saved-week-picker"
                  aria-expanded={showWeekPicker}
                  aria-describedby="saved-menu-title"
                  className="desktop:hidden"
                  onClick={() => setShowWeekPicker(true)}
                >
                  <CalendarDays aria-hidden="true" />
                  <span className="hidden @min-[350px]:inline">{t("menu.saved.change_week")}</span>
                </Button>
              </div>
              {!menu && <div className="mb-md">{shoppingListLink}</div>}
              {loadingMenu && <p role="status">{t("menu.screen.finding_menu")}</p>}
              {menuError && (
                <div className="mb-lg space-y-sm">
                  <Notice>{errorMessage(menuError)}</Notice>
                  <Button
                    variant="outline"
                    disabled={fetchingMenu}
                    onClick={() => void refetchMenu()}
                  >
                    {t("common.try_again")}
                  </Button>
                </div>
              )}
              {menu && (
                <MenuView
                  key={menu.id}
                  menu={menu}
                  header={shoppingListLink}
                  onOpenMeal={openMeal}
                  selectionEnabled={
                    !showWeekPicker && !isRegenerating && !menuError && menuFetchStatus === "idle"
                  }
                  isSaving={isSaving}
                  setMissingMenuId={setMissingMenuId}
                />
              )}
            </section>
          )}
        </div>
      )}
    </section>
  );
}
