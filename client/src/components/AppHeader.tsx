import { Link } from "react-router";

import { useI18n } from "../i18n";
import { AppHeaderMenu } from "./AppHeaderMenu";
import { FlowerArt } from "./FlowerArt";

export function AppHeader() {
  const { t } = useI18n();

  return (
    <header className="flex h-[70px] items-center justify-between gap-xs tablet:h-[86px]">
      <Link
        to="/"
        aria-label={t("app_header.home")}
        className="flex items-center gap-xs rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring tablet:gap-sm"
      >
        <div className="grid size-[44px] -rotate-6 place-items-center rounded-[12px_12px_12px_4px] bg-primary">
          <FlowerArt className="h-auto w-[40px] rotate-6" />
        </div>
        <div>
          <p className="hidden">{t("common.weekly_table")}</p>
          <h1 className="m-0 font-display text-[24px] font-bold tracking-[-.04em] tablet:text-[27px]">
            comal
          </h1>
        </div>
      </Link>
      <AppHeaderMenu />
    </header>
  );
}
