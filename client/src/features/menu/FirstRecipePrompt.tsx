import type { ReactNode } from "react";

import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";
import { useMealDialog } from "../meals/useMealDialog";

export function FirstRecipePrompt({ secondaryAction }: { secondaryAction?: ReactNode }) {
  const { t } = useI18n();
  const { openCreateMeal } = useMealDialog();
  const addRecipe = (
    <Button
      size="lg"
      className={secondaryAction ? "min-w-0 flex-1 whitespace-normal" : undefined}
      onClick={({ currentTarget }) => openCreateMeal(currentTarget)}
    >
      {secondaryAction ? (
        <span className="min-w-24">{t("menu.screen.add_first_recipe")}</span>
      ) : (
        t("menu.screen.add_first_recipe")
      )}
    </Button>
  );

  return (
    <>
      <p className="m-0 max-w-prose text-body text-muted">{t("menu.screen.recipe_help")}</p>
      {secondaryAction ? (
        <div className="flex gap-xs">
          {secondaryAction}
          {addRecipe}
        </div>
      ) : (
        addRecipe
      )}
    </>
  );
}
