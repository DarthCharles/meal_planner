import { Link } from "react-router";

import { useI18n } from "../i18n";
import { AppHeaderMenu } from "./AppHeaderMenu";
import { Brand } from "./Brand";

export function AppHeader() {
  const { t } = useI18n();

  return (
    <header className="flex h-[70px] items-center justify-between gap-xs tablet:h-[86px]">
      <Link
        to="/"
        aria-label={t("app_header.home")}
        className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <Brand />
      </Link>
      <AppHeaderMenu />
    </header>
  );
}
