import { useState } from "react";

import { Button } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { isAuthenticationError } from "../../api";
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
  const [formOpened, setFormOpened] = useState(false);
  const {
    data: types,
    isPending: loadingTypes,
    isFetching: fetchingTypes,
    error: typesError,
    refetch: retryTypes,
  } = useMealTypes();
  const {
    data: units,
    isPending: loadingUnits,
    isFetching: fetchingUnits,
    error: unitsError,
    refetch: retryUnits,
  } = useUnits();
  const loading = loadingTypes || loadingUnits;
  const authError = [typesError, unitsError].find(isAuthenticationError);
  const optionsError = authError ?? typesError ?? unitsError;
  const catalogsUnavailable = !types || !units;
  const showDemo = !authError && ((typesError && !types) || (unitsError && !units));
  if (!formOpened && !loading && (!authError || !catalogsUnavailable)) setFormOpened(true);

  return (
    <>
      {optionsError && (
        <Notice>{showDemo ? t("common.demo_mode") : errorMessage(optionsError)}</Notice>
      )}
      {(authError || (catalogsUnavailable && optionsError)) && (
        <Button
          variant="outline"
          className="my-sm min-h-11"
          disabled={fetchingTypes || fetchingUnits}
          onClick={() => {
            if (typesError) void retryTypes();
            if (unitsError) void retryUnits();
          }}
        >
          {t("common.try_again")}
        </Button>
      )}
      {loading && (
        <>
          <p role="status" className="text-body text-muted-foreground">
            {t("meals.dialog.loading_options")}
          </p>
          {!formOpened && (
            <Button variant="ghost" className="mt-md" onClick={onClose}>
              {t("common.cancel")}
            </Button>
          )}
        </>
      )}
      {formOpened && (
        <MealForm
          mealTypes={types ?? (showDemo ? demoMealTypes : [])}
          units={units ?? (showDemo ? demoUnits : [])}
          initialMeal={initialMeal}
          onSaved={onSaved}
          submissionBlocked={catalogsUnavailable}
        />
      )}
    </>
  );
}
