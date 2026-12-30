import { useState } from "react";

import { Input, Label, Textarea } from "@darthcharles/greda";
import { FormProvider, useFieldArray, useForm } from "react-hook-form";

import type { Meal, MealTypeCatalog, MealTypeCode, UnitCatalog } from "@api/types";

import { isApiError } from "../../api";
import { type Locale, useI18n } from "../../i18n";
import { fieldErrorMessages } from "../../i18n/apiMessages";
import { ingredientName } from "../../ingredientNames";
import type { MealFormValues, RecipeWarning } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { ingredientFieldForError, type IngredientRowErrors, recipeRows } from "./ingredientDraft";
import { IngredientManager } from "./IngredientManager";
import { recipeQuantityDraft } from "./quantity";
import type { useSaveMeal } from "./queries";
import { RecipePlanField } from "./RecipePlanField";

export const recipeFormId = "recipe-editor-form";

const topLevelFields = ["name", "servings", "recipe_url", "meal_types", "preferred_days"] as const;

function initialValues(meal: Meal | null, locale: Locale, mealType?: MealTypeCode): MealFormValues {
  return {
    name: meal?.name ?? "",
    servings: meal ? String(meal.servings) : "",
    instructions: meal?.instructions ?? "",
    recipe_url: meal?.recipe_url ?? "",
    meal_types: meal?.meal_types ?? (mealType ? [mealType] : []),
    preferred_days: meal?.preferred_days ?? [],
    ingredients:
      meal?.ingredients.map((row) => ({
        ingredient_id: row.ingredient_id,
        name: ingredientName(row, locale),
        quantity: recipeQuantityDraft(row.quantity, row.unit),
        unit: row.unit,
        note: row.note ?? "",
      })) ?? [],
  };
}

export function MealForm({
  mealTypes,
  units,
  initialMeal,
  initialMealType,
  onSaved,
  submissionBlocked,
  saveMeal,
  saving,
  resetSave,
}: {
  initialMeal: Meal | null;
  /** The meal time a new recipe starts with. Part of the defaults, so it is not a change. */
  initialMealType?: MealTypeCode;
  onSaved: (meal: Meal, warnings: RecipeWarning[]) => void;
  mealTypes: MealTypeCatalog[];
  units: UnitCatalog[];
  submissionBlocked: boolean;
  saveMeal: ReturnType<typeof useSaveMeal>["mutate"];
  saving: boolean;
  resetSave: () => void;
}) {
  const { t, locale } = useI18n();
  const methods = useForm<MealFormValues>({
    defaultValues: initialValues(initialMeal, locale, initialMealType),
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = methods;
  const ingredientArray = useFieldArray({ control: methods.control, name: "ingredients" });
  const [rowErrors, setRowErrors] = useState<Record<string, IngredientRowErrors>>({});
  useEditorDraft(isDirty);

  function updateRowErrors(id: string, errors?: IngredientRowErrors) {
    setRowErrors((current) => {
      if (errors) return { ...current, [id]: errors };
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  const submit = (form: MealFormValues) => {
    const { ingredients, formIndexes } = recipeRows(form.ingredients);
    saveMeal(
      {
        id: initialMeal?.id,
        meal: {
          name: form.name.trim(),
          instructions: form.instructions.trim() || null,
          servings: Number(form.servings),
          recipe_url: form.recipe_url.trim() || null,
          meal_types: form.meal_types,
          preferred_days: form.preferred_days,
          ingredients,
        },
      },
      {
        onSuccess: ({ data, warnings }) => onSaved(data, warnings),
        onError: (failure) => {
          if (!isApiError(failure, "validation_failed")) return;
          const messages = Object.entries(fieldErrorMessages(failure));
          const rejectedRows: Record<string, IngredientRowErrors> = {};
          for (const [key, message] of messages) {
            const entry = ingredientFieldForError(key, formIndexes);
            const rowId = entry && ingredientArray.fields[entry.index]?.id;
            if (entry && rowId) {
              (rejectedRows[rowId] ??= {})[entry.field] = message;
            }
            const field = topLevelFields.find((name) => name === key);
            if (field) setError(field, { type: "server", message });
          }
          setRowErrors(rejectedRows);
          const focusField = topLevelFields.find((field) =>
            messages.some(([key]) => key === field),
          );
          if (focusField) methods.setFocus(focusField);
        },
      },
    );
  };

  function fieldError(field: "name" | "recipe_url") {
    const message = errors[field]?.message;
    return (
      message && (
        <p id={`meal-${field}-error`} role="alert" className="m-0 text-caption text-destructive">
          {message}
        </p>
      )
    );
  }

  return (
    <FormProvider {...methods}>
      <form
        id={recipeFormId}
        className="[@media(min-height:421px)]:[&_:is(input,textarea,button)]:scroll-mb-[calc(8rem+env(safe-area-inset-bottom))]"
        noValidate
        onSubmit={(event) => {
          if (saving || submissionBlocked) {
            event.preventDefault();
            return;
          }
          resetSave();
          setRowErrors({});
          void handleSubmit(submit)(event);
        }}
      >
        <div className="grid min-w-0 gap-md">
          <div className="grid gap-xs">
            <Label htmlFor="meal-name">{t("meals.form.name")}</Label>
            <Input
              id="meal-name"
              readOnly={saving}
              maxLength={120}
              {...register("name", {
                validate: (value) => !!value.trim() || t("meals.form.name_required"),
              })}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "meal-name-error" : undefined}
              placeholder={t("meals.form.meal_example")}
            />
            {fieldError("name")}
          </div>
          <RecipePlanField mealTypes={mealTypes} disabled={saving} />
          <IngredientManager
            units={units}
            disabled={saving}
            ingredientArray={ingredientArray}
            rowErrors={rowErrors}
            onRowErrorsChange={updateRowErrors}
          />
          <Label className="grid min-w-0 gap-xs">
            <span>
              {t("meals.form.instructions")}{" "}
              <span className="text-caption text-muted-foreground">{t("common.optional")}</span>
            </span>
            <Textarea {...register("instructions")} rows={3} readOnly={saving} />
          </Label>
          <div className="grid gap-xs">
            <Label htmlFor="meal-recipe-url">
              {t("meals.form.recipe_url")}{" "}
              <span className="text-caption text-muted-foreground">{t("common.optional")}</span>
            </Label>
            <Input
              id="meal-recipe-url"
              readOnly={saving}
              type="url"
              {...register("recipe_url")}
              aria-invalid={!!errors.recipe_url}
              aria-describedby={errors.recipe_url ? "meal-recipe_url-error" : undefined}
              placeholder="https://..."
            />
            {fieldError("recipe_url")}
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
