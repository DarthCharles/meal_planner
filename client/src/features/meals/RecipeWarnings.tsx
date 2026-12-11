import { Button } from "@darthcharles/greda";
import { Link } from "react-router";

import type { Meal } from "@api/types";

import { useI18n } from "../../i18n";
import { recipeWarningMessage } from "../../i18n/apiMessages";
import type { RecipeWarning } from "../../types";
import { useIngredients } from "./queries";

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
  const { t } = useI18n();
  const { data: catalog } = useIngredients();
  const rowName = (row: number) =>
    meal.ingredients[row]?.name ?? t("meals.ingredient_manager.ingredient");
  const ingredientName = (id: string) => catalog?.find((item) => item.id === id)?.name;
  return (
    <section
      aria-labelledby="recipe-warnings-title"
      className="mb-lg grid gap-sm rounded-lg border border-primary bg-muted p-md"
    >
      <h3 id="recipe-warnings-title" className="m-0 text-label">
        {t("meals.warnings.title")}
      </h3>
      <ul className="m-0 grid gap-xs pl-lg text-body">
        {warnings.map((warning, index) => {
          const row = "row" in warning ? meal.ingredients[warning.row] : undefined;
          const fixable =
            row &&
            (warning.code === "similar_ingredient_created" || warning.code === "cannot_convert");
          return (
            <li key={index}>
              {recipeWarningMessage(warning, rowName, ingredientName)}
              {fixable && (
                <>
                  {" "}
                  <Link
                    to={`/ingredients/${row.ingredient_id}/edit`}
                    className="text-action underline underline-offset-4"
                  >
                    {t("meals.warnings.edit_ingredient", { name: row.name })}
                  </Link>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <Button className="min-h-11 justify-self-end" onClick={onDone}>
        {t("meals.warnings.done")}
      </Button>
    </section>
  );
}
