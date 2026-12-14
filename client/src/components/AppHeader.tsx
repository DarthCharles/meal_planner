import { Link } from "react-router";

import { useI18n } from "../i18n";
import { AppHeaderMenu } from "./AppHeaderMenu";
import { BrandMark } from "./BrandMark";

export function AppHeader() {
  const { t } = useI18n();

  return (
    <header className="flex h-[70px] items-center justify-between gap-xs tablet:h-[86px]">
      <Link
        to="/"
        aria-label={t("app_header.home")}
        className="flex items-center gap-xs rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring tablet:gap-sm"
      >
        <BrandMark />
        <div>
          <p className="hidden">{t("common.weekly_table")}</p>
          <h1 className="m-0 font-heading text-[24px] font-bold tracking-[-.04em] tablet:text-[27px]">
            comal
          </h1>
        </div>
      </Link>
      <AppHeaderMenu />
    </header>
  );
}
