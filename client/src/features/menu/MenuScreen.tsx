import { Button } from "@darthcharles/greda";
import { Link } from "react-router";

import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useMealDialog } from "../meals/useMealDialog";
import { localDateKey } from "./menuDates";
import { MenuHero } from "./MenuHero";
import { MenuView } from "./MenuView";
import { NextWeekPlan } from "./NextWeekPlan";
import { useHome, useMenuEditStatus, usePlanWeek } from "./queries";

export function MenuScreen() {
  const { t } = useI18n();
  const { openMeal, openCreateMeal } = useMealDialog();
  const now = new Date();
  const today = localDateKey(now);
  const {
    data: home,
    isPending: loading,
    isError,
    error,
    isFetching,
    fetchStatus,
    refetch,
  } = useHome(today);
  const { mutate: planWeek, isPending: generating, error: generationError } = usePlanWeek();
  const currentMenu = home?.current_menu;
  const { isSaving, showMissingMenuNotice, setMissingMenuId } = useMenuEditStatus(currentMenu?.id);
  const canAddRecipe = !!home && !currentMenu && home.next_week_menu_id === null;
  const firstRecipe = canAddRecipe && home?.has_meals === false;

  return (
    <div className="space-y-lg tablet:space-y-xl">
      {showMissingMenuNotice && <Notice>{t("menu.edit.menu_not_found")}</Notice>}
      {isError && (
        <div className="my-sm space-y-sm">
          <Notice>
            {errorMessage(error, home ? "menu.screen.refresh_error" : "menu.screen.load_error")}
          </Notice>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t(isFetching ? "menu.screen.retrying" : "common.try_again")}
          </Button>
        </div>
      )}
      {loading && (
        <>
          <section className="mt-xs rounded-[30px] bg-card p-md tablet:p-lg">
            <p className="m-0 text-body text-secondary" role="status">
              {t("menu.hero.finding_menu")}
            </p>
          </section>
          <MenuView menu={null} loading onOpenMeal={openMeal} />
        </>
      )}
      {home && currentMenu && (
        <>
          <MenuHero menu={currentMenu} now={now} onOpenMeal={openMeal} />
          <section aria-labelledby="current-week-title">
            <MenuView
              menu={currentMenu}
              loading={false}
              header={
                <h2
                  id="current-week-title"
                  className="m-0 font-heading text-[28px] font-semibold tracking-[-.03em]"
                >
                  {t("menu.screen.this_week")}
                </h2>
              }
              onOpenMeal={openMeal}
              selectionEnabled={!isError && fetchStatus === "idle"}
              isSaving={isSaving}
              setMissingMenuId={setMissingMenuId}
              homeDate={today}
            />
          </section>
        </>
      )}
      {home && !currentMenu && (
        <section className="mt-xs rounded-[30px] bg-card p-md tablet:p-lg">
          <h2 className="m-0 font-heading text-[28px] font-semibold">
            {t("menu.screen.no_current_week")}
          </h2>
          {firstRecipe && (
            <p className="mt-xs mb-0 max-w-prose text-body text-secondary">
              {t("menu.hero.recipe_help")}
            </p>
          )}
          {(canAddRecipe || home.has_menus) && (
            <div className="mt-md flex flex-wrap gap-xs">
              {canAddRecipe && (
                <Button
                  variant={firstRecipe ? "default" : "outline"}
                  className="min-h-11"
                  onClick={({ currentTarget }) => openCreateMeal(currentTarget)}
                >
                  {t(firstRecipe ? "menu.hero.add_first_recipe" : "menu.hero.add_recipe")}
                </Button>
              )}
              {home.has_menus && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link to="/saved-menus">{t("menu.screen.browse_saved")}</Link>
                </Button>
              )}
            </div>
          )}
        </section>
      )}
      {home && !firstRecipe && (
        <NextWeekPlan
          week={home.next_week}
          savedMenuId={home.next_week_menu_id}
          disabled={isFetching || isError}
          generateMenu={() => {
            const menuId = home.next_week_menu_id;
            planWeek(menuId ? { menuId, today } : { weekStart: home.next_week.week_start });
          }}
          generating={generating}
          error={generationError}
        />
      )}
    </div>
  );
}
