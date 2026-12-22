import { Button } from "@darthcharles/greda";
import { ShoppingBasket } from "@darthcharles/greda/icons";
import { Link } from "react-router";

import { SkeletonButton } from "../../components/SkeletonButton";
import { useI18n } from "../../i18n";

export function MenuShoppingAction({
  destination,
  size,
  className,
}: {
  destination?: { menuId: string; from: string; savedMenusKey?: string };
  size?: "lg";
  className: string;
}) {
  const { t } = useI18n();
  const label = (
    <>
      <ShoppingBasket aria-hidden="true" />
      <span className="min-[375px]:hidden">{t("menu.home.shopping_short")}</span>
      <span className="hidden min-[375px]:inline">{t("shopping_list.title")}</span>
    </>
  );

  return destination ? (
    <Button asChild variant="outline" size={size} className={className}>
      <Link
        to={`/menus/${destination.menuId}/shopping-list`}
        state={{ from: destination.from, savedMenusKey: destination.savedMenusKey }}
        aria-label={t("shopping_list.title")}
      >
        {label}
      </Link>
    </Button>
  ) : (
    <SkeletonButton variant="outline" size={size} className={className}>
      {label}
    </SkeletonButton>
  );
}
