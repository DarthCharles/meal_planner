import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { Link, useLocation, useParams } from "react-router";

import { useI18n } from "../../i18n";
import { routeId } from "../navigation/useWorkspaceNavigation";
import { ShoppingListContent } from "./ShoppingListContent";
import { savedMenusEntry } from "./useSavedMenusScroll";

export function ShoppingListScreen() {
  const { menuId } = useParams();
  const location = useLocation();
  const from: unknown = location.state?.from;
  const weekPath = routeId(menuId) ? `/menus/${menuId}` : undefined;
  const returnTo = from === "/" || (weekPath && from === weekPath) ? from : "/saved-menus";
  const savedMenusKey = from === returnTo ? savedMenusEntry(location.state) : undefined;
  const { t } = useI18n();
  return (
    <section aria-labelledby="shopping-list-title" className="pb-xl">
      <Button asChild variant="link" className="mb-sm">
        <Link to={returnTo} state={{ savedMenusKey }}>
          <ArrowLeft aria-hidden="true" className="mr-xs size-4" />
          {t("shopping_list.back")}
        </Link>
      </Button>
      <h2 id="shopping-list-title" className="mb-md text-title">
        {t("shopping_list.title")}
      </h2>
      {menuId && <ShoppingListContent key={menuId} menuId={menuId} />}
    </section>
  );
}
