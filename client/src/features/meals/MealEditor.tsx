import { useState } from "react";

import { Button } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { isAuthenticationError } from "../../api";
import { ActionBar } from "../../components/ActionBar";
import { Notice } from "../../components/Notice";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { demoMealTypes, demoUnits } from "../../demoData";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import type { RecipeWarning } from "../../types";
import { MealForm, recipeFormId } from "./MealForm";
import { useMealTypes, useSaveMeal, useUnits } from "./queries";

type MealEditorRecord =
  { status: "unavailable" } | { status: "new" } | { status: "edit"; meal: Meal };

type MealEditorProps = {
  record: MealEditorRecord;
  formKey?: number;
  onClose: () => void;
  onSaved: (meal: Meal, warnings: RecipeWarning[]) => void;
};

export function MealEditor({ record, formKey, onClose, onSaved }: MealEditorProps) {
  const { t } = useI18n();
  const [formOpened, setFormOpened] = useState(false);
  const { mutate: saveMeal, isPending: saving, error: saveError, reset: resetSave } = useSaveMeal();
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
  const formError = saveError ? errorMessage(saveError) : undefined;
  const available = record.status !== "unavailable";
  const loading = loadingTypes || loadingUnits;
  const authError = [typesError, unitsError].find(isAuthenticationError);
  const optionsError = authError ?? typesError ?? unitsError;
  const catalogsUnavailable = !types || !units;
  const showDemo = !authError && ((typesError && !types) || (unitsError && !units));
  if (available && !formOpened && !loading && (!authError || !catalogsUnavailable))
    setFormOpened(true);

  return (
    <>
      <div className="pb-md">
        {available && optionsError && (
          <Notice>{showDemo ? t("common.demo_mode") : errorMessage(optionsError)}</Notice>
        )}
        {available && (authError || (catalogsUnavailable && optionsError)) && (
          <Button
            variant="outline"
            className="my-sm"
            disabled={fetchingTypes || fetchingUnits}
            onClick={() => {
              if (typesError) void retryTypes();
              if (unitsError) void retryUnits();
            }}
          >
            {t("common.try_again")}
          </Button>
        )}
        {available && loading && (
          <p role="status" className="text-body text-muted-foreground">
            {t("meals.dialog.loading_options")}
          </p>
        )}
        {available && formOpened && (
          <MealForm
            key={formKey}
            saveMeal={saveMeal}
            saving={saving}
            resetSave={resetSave}
            mealTypes={types ?? (showDemo ? demoMealTypes : [])}
            units={units ?? (showDemo ? demoUnits : [])}
            initialMeal={record.status === "edit" ? record.meal : null}
            onSaved={onSaved}
            submissionBlocked={catalogsUnavailable}
          />
        )}
      </div>
      <ActionBar>
        <ResponsiveActions
          feedback={
            formError && (
              <p
                role="alert"
                className="m-0 mr-auto max-w-prose text-caption wrap-anywhere text-destructive"
              >
                {formError}
              </p>
            )
          }
        >
          <Button type="button" variant="ghost" size="lg" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            size="lg"
            form={recipeFormId}
            loading={saving}
            disabled={!available || !formOpened || catalogsUnavailable}
          >
            {saving ? t("common.saving") : t("meals.form.save_meal")}
          </Button>
        </ResponsiveActions>
      </ActionBar>
    </>
  );
}
