import { Button } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { useI18n } from "../../i18n";
import { recipeWarningMessage } from "../../i18n/apiMessages";
import { ingredientName } from "../../ingredientNames";
import type { RecipeWarning } from "../../types";

/** Likely mistakes a recipe save reported, shown above the saved recipe. */
export function RecipeWarnings({
  meal,
  warnings,
  onDone,
}: {
  meal: Meal;
  warnings: RecipeWarning[];
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const rowName = (index: number) => {
    const row = meal.ingredients[index];
    return row ? ingredientName(row, locale) : t("meals.ingredient_manager.ingredient");
  };
  return (
    <section
      aria-labelledby="recipe-warnings-title"
      className="mb-lg grid gap-sm rounded-lg border border-primary bg-muted p-md"
    >
      <h3 id="recipe-warnings-title" className="m-0 text-label">
        {t("meals.warnings.title")}
      </h3>
      <ul className="m-0 grid gap-xs pl-lg text-body">
        {warnings.map((warning, index) => (
          <li key={index}>{recipeWarningMessage(warning, rowName)}</li>
        ))}
      </ul>
      <Button className="justify-self-end" onClick={onDone}>
        {t("meals.warnings.done")}
      </Button>
    </section>
  );
}
