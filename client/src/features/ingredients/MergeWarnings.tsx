import { Button } from "@darthcharles/greda";

import type { Ingredient } from "@api/types";

import { useI18n } from "../../i18n";
import { mergeWarningMessage } from "../../i18n/apiMessages";
import type { MergeWarning } from "../../types";

/** The result of merging another ingredient into this one. */
export function MergeWarnings({
  ingredient,
  source,
  warnings,
  onDone,
}: {
  ingredient: Ingredient;
  source: string;
  warnings: MergeWarning[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const mealName = (id: string) =>
    ingredient.meals.find((meal) => meal.id === id)?.name ?? t("preview.meal");
  return (
    <section
      aria-labelledby="merge-result-title"
      className="mb-lg grid gap-sm rounded-lg border border-primary bg-muted p-md"
    >
      <h3 id="merge-result-title" role="status" className="m-0 text-label">
        {t("ingredients.merge.merged", { source, target: ingredient.name })}
      </h3>
      {warnings.length > 0 && (
        <>
          <p className="m-0 text-body">{t("ingredients.merge.warnings_help")}</p>
          <ul className="m-0 grid gap-xs pl-lg text-body">
            {warnings.map((warning, index) => (
              <li key={index}>{mergeWarningMessage(warning, mealName(warning.meal_id))}</li>
            ))}
          </ul>
        </>
      )}
      <Button variant="outline" className="min-h-11 justify-self-end" onClick={onDone}>
        {t("meals.warnings.done")}
      </Button>
    </section>
  );
}
