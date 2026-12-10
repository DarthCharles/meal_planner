import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { Link, useLocation, useParams } from "react-router";

import { useI18n } from "../../i18n";
import { ShoppingListContent } from "./ShoppingListContent";

export function ShoppingListScreen() {
  const { menuId } = useParams();
  const location = useLocation();
  const returnTo = location.state?.from === "/" ? "/" : "/saved-menus";
  const { t } = useI18n();
  return (
    <section aria-labelledby="shopping-list-title" className="pb-xl">
      <Button asChild variant="link" className="mb-sm min-h-11 px-0">
        <Link to={returnTo} state={{ selectedMenuId: menuId }}>
          <ArrowLeft aria-hidden="true" className="mr-xs size-4" />
          {t("shopping_list.back")}
        </Link>
      </Button>
      <h2 id="shopping-list-title" className="mb-md font-heading text-[32px] font-semibold">
        {t("shopping_list.title")}
      </h2>
      {menuId && <ShoppingListContent key={menuId} menuId={menuId} />}
    </section>
  );
}
