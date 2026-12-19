import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";
import { useMealDialog } from "../meals/useMealDialog";

export function FirstRecipePrompt() {
  const { t } = useI18n();
  const { openCreateMeal } = useMealDialog();

  return (
    <>
      <p className="m-0 max-w-prose text-body text-muted">{t("menu.screen.recipe_help")}</p>
      <Button size="lg" onClick={({ currentTarget }) => openCreateMeal(currentTarget)}>
        {t("menu.screen.add_first_recipe")}
      </Button>
    </>
  );
}
