import { Button } from "@darthcharles/greda";
import { Link } from "react-router";

import type { Week } from "@api/types";

import { useDialog } from "../../components/dialog/useDialog";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { formatMenuDateRange } from "./menuDates";

export function NextWeekPlan({
  week,
  savedMenuId,
  disabled,
  generateMenu,
  generating,
  error,
}: {
  week: Week;
  savedMenuId: string | null;
  disabled: boolean;
  generateMenu: () => void;
  generating: boolean;
  error: Error | null;
}) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const hasSavedMenu = savedMenuId !== null;
  const planLabel = hasSavedMenu ? "menu.next_week.regenerate" : "menu.next_week.plan";

  function confirmReplacement(button: HTMLButtonElement) {
    openDialog({
      title: () => t("menu.next_week.replace_title"),
      description: () => t("menu.next_week.replace_help", { dates: formatMenuDateRange(week) }),
      returnFocus: button,
      content: ({ close }) => (
        <div className="mt-lg flex flex-wrap justify-end gap-xs">
          <Button variant="outline" className="min-h-11" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            className="min-h-11"
            onClick={() => {
              close();
              generateMenu();
            }}
          >
            {t("menu.next_week.replace")}
          </Button>
        </div>
      ),
    });
  }

  return (
    <section
      aria-labelledby="next-week-title"
      className="grid gap-sm rounded-2xl border border-secondary bg-card p-md tablet:grid-cols-[minmax(0,1fr)_auto] tablet:items-center tablet:p-lg"
    >
      <div>
        <h2 id="next-week-title" className="m-0 font-heading text-[26px] font-semibold">
          {t("menu.next_week.title")}
        </h2>
        <p className="mt-2xs mb-0 text-caption text-muted-foreground">
          {formatMenuDateRange(week, false)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-xs">
        {hasSavedMenu && (
          <Button asChild className="h-auto min-h-11 grow whitespace-normal">
            <Link to="/saved-menus" state={{ selectedMenuId: savedMenuId }}>
              {t("menu.next_week.view")}
            </Link>
          </Button>
        )}
        <Button
          variant={hasSavedMenu ? "outline" : "default"}
          className="h-auto min-h-11 grow whitespace-normal"
          aria-haspopup={hasSavedMenu ? "dialog" : undefined}
          disabled={disabled || generating}
          onClick={(event) => {
            if (hasSavedMenu) confirmReplacement(event.currentTarget);
            else generateMenu();
          }}
        >
          {t(generating ? "menu.next_week.planning" : planLabel)}
        </Button>
      </div>
      {error && (
        <div className="tablet:col-span-2">
          <Notice>{errorMessage(error)}</Notice>
        </div>
      )}
    </section>
  );
}
