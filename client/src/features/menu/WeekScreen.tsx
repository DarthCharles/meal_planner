import { type ReactNode, useLayoutEffect, useState } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";

import type { MenuSummary } from "@api/types";

import { isApiError } from "../../api";
import { useDialog } from "../../components/dialog/useDialog";
import { Notice } from "../../components/Notice";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { queryKeys } from "../../queryKeys";
import { routeId } from "../navigation/useWorkspaceNavigation";
import {
  formatCompactMenuDateRange,
  formatMenuMonth,
  isCurrentWeek,
  localDateKey,
} from "./menuDates";
import { useHome, useMenu, useMenuEditStatus, usePlanWeek } from "./queries";
import { SavedLoadError } from "./SavedLoadError";
import { useLocalDate } from "./useLocalDate";
import { savedMenusEntry } from "./useSavedMenusScroll";
import { WeekMenu, WeekMenuLoading } from "./WeekMenu";

export function WeekScreen() {
  const { t } = useI18n();
  const menuId = routeId(useParams<"menuId">().menuId);
  const savedMenusKey = savedMenusEntry(useLocation().state);
  useLayoutEffect(() => {
    if (!menuId) window.scrollTo({ top: 0, behavior: "instant" });
  }, [menuId]);

  const backLink = (
    <Button asChild variant="link">
      <Link to="/saved-menus" state={{ savedMenusKey }}>
        <ArrowLeft aria-hidden="true" />
        {t("menu.week.back")}
      </Link>
    </Button>
  );

  return (
    <section
      aria-label={t("menu.week.label")}
      className="space-y-sm pb-xl has-[[data-page-footer]]:pb-0"
    >
      {menuId ? (
        <WeekContent
          key={menuId}
          menuId={menuId}
          savedMenusKey={savedMenusKey}
          backLink={backLink}
        />
      ) : (
        <>
          {backLink}
          <Notice>{t("errors.menu_not_found")}</Notice>
        </>
      )}
    </section>
  );
}

function WeekContent({
  menuId,
  savedMenusKey,
  backLink,
}: {
  menuId: string;
  savedMenusKey?: string;
  backLink: ReactNode;
}) {
  const { t } = useI18n();
  const today = useLocalDate();
  const wide = useMediaQuery("(min-width: 901px)");
  const client = useQueryClient();
  const { data: home } = useHome(today);
  const { data: menu, isPending, error, refetch, isFetching, fetchStatus } = useMenu(menuId);
  const { isSaving, isRegenerating, regenerationError } = useMenuEditStatus(menuId);
  const { mutate: regenerate } = usePlanWeek();
  const { openDialog } = useDialog();
  const [removed, setRemoved] = useState(false);
  const missing =
    removed ||
    isApiError(error, "menu_not_found") ||
    isApiError(regenerationError, "menu_not_found");
  const showMenu = !!menu && !missing;

  useLayoutEffect(() => {
    if (!showMenu) window.scrollTo({ top: 0, behavior: "instant" });
  }, [showMenu]);

  const loadError = error && (
    <SavedLoadError
      error={error}
      message={menu ? "menu.screen.refresh_error" : "menu.screen.load_error"}
      fetching={isFetching}
      retry={() => void refetch()}
    />
  );

  if (!missing && isPending) {
    const summary = client
      .getQueryData<MenuSummary[]>(queryKeys.menuSummaries)
      ?.find(({ id }) => id === menuId);
    const snapshot = home?.current_menu?.id === menuId ? home.current_menu : undefined;
    const week = snapshot ?? (home?.next_week_menu_id === menuId ? home.next_week : summary);
    return (
      <div>
        <p role="status" className="sr-only">
          {t("menu.screen.finding_menu")}
        </p>
        <WeekMenuLoading
          backLink={backLink}
          wide={wide}
          today={today}
          week={week}
          snapshot={snapshot}
        />
      </div>
    );
  }

  if (!menu || missing) {
    return (
      <>
        {backLink}
        {missing ? <Notice>{t("errors.menu_not_found")}</Notice> : loadError}
      </>
    );
  }

  const past = menu.week_end < today;
  const current = isCurrentWeek(menu, today);
  const status = past ? "menu.saved.past" : current ? "menu.saved.current" : "menu.saved.upcoming";
  const dates = formatCompactMenuDateRange(menu);
  const weekLabel = current
    ? t("menu.screen.this_week")
    : home?.next_week.week_start === menu.week_start
      ? t("menu.week_plan.next_week")
      : formatMenuMonth(menu.week_start, false);
  const canEdit = !isRegenerating && !error && fetchStatus === "idle";

  function confirmRegeneration(button: HTMLButtonElement) {
    openDialog({
      title: () => t("menu.week.replace_title"),
      description: () => t("menu.week.replace_help", { dates }),
      returnFocus: button,
      content: ({ close }) => (
        <div className="mt-lg flex flex-wrap justify-end gap-xs">
          <Button size="lg" variant="outline" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            size="lg"
            onClick={() => {
              close();
              regenerate({ menuId, today: localDateKey(new Date()) });
            }}
          >
            {t("menu.week.replace")}
          </Button>
        </div>
      ),
    });
  }

  return (
    <WeekMenu
      menu={menu}
      backLink={backLink}
      loadNotice={loadError}
      regenerationNotice={regenerationError && <Notice>{errorMessage(regenerationError)}</Notice>}
      savedMenusKey={savedMenusKey}
      weekLabel={weekLabel}
      dates={dates}
      status={status}
      today={today}
      wide={wide}
      canEdit={canEdit}
      saving={isSaving}
      regenerating={isRegenerating}
      canRegenerate={!isApiError(regenerationError, "menu_in_past")}
      onRegenerate={confirmRegeneration}
      onMissingMenu={() => setRemoved(true)}
    />
  );
}
