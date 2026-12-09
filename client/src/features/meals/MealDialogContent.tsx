import { Button } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { Notice } from "../../components/Notice";
import { demoMealTypes, demoUnits } from "../../demoData";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import type { RecipeWarning } from "../../types";
import { MealForm } from "./MealForm";
import { useMealTypes, useUnits } from "./queries";

type MealDialogContentProps = {
  initialMeal: Meal | null;
  onClose: () => void;
  onSaved: (meal: Meal, warnings: RecipeWarning[]) => void;
};

export function MealDialogContent({ initialMeal, onClose, onSaved }: MealDialogContentProps) {
  const { t } = useI18n();
  const {
    data: types,
    isPending: loadingTypes,
    isError: typesFailed,
    error: typesError,
  } = useMealTypes();
  const {
    data: units,
    isPending: loadingUnits,
    isError: unitsFailed,
    error: unitsError,
  } = useUnits();
  const loading = loadingTypes || loadingUnits;
  const optionsError =
    (typesFailed && !types) || (unitsFailed && !units)
      ? t("common.demo_mode")
      : typesError || unitsError
        ? errorMessage(typesError ?? unitsError)
        : undefined;
  return (
    <>
      {optionsError && <Notice>{optionsError}</Notice>}
      {loading ? (
        <>
          <p role="status" className="text-body text-muted-foreground">
            {t("meals.dialog.loading_options")}
          </p>
          <Button variant="ghost" className="mt-md" onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </>
      ) : (
        <MealForm
          mealTypes={types ?? demoMealTypes}
          units={units ?? demoUnits}
          initialMeal={initialMeal}
          onSaved={onSaved}
        />
      )}
    </>
  );
}
