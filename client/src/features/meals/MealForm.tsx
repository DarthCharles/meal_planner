import { Button, Input, Label, Textarea } from "@darthcharles/greda";
import { Controller, FormProvider, useForm } from "react-hook-form";

import type { Meal, MealTypeCatalog, UnitCatalog } from "@api/types";

import { isApiError } from "../../api";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { MealFormValues, RecipeWarning } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { formFieldForError, recipeRows } from "./ingredientDraft";
import { IngredientManager } from "./IngredientManager";
import { mealTypeLabel } from "./mealTypes";
import { PreferredDaysField } from "./PreferredDaysField";
import { recipeQuantityDraft } from "./quantity";
import { useSaveMeal } from "./queries";

const topLevelFields = ["name", "servings", "recipe_url", "meal_types", "preferred_days"] as const;

function initialValues(meal: Meal | null): MealFormValues {
  return {
    name: meal?.name ?? "",
    servings: meal ? String(meal.servings) : "",
    instructions: meal?.instructions ?? "",
    recipe_url: meal?.recipe_url ?? "",
    meal_types: meal?.meal_types ?? [],
    preferred_days: meal?.preferred_days ?? [],
    ingredients:
      meal?.ingredients.map(({ ingredient_id, name, quantity, unit, note }) => ({
        ingredient_id,
        name,
        quantity: recipeQuantityDraft(quantity, unit),
        unit,
        note: note ?? "",
      })) ?? [],
  };
}

export function MealForm({
  mealTypes,
  units,
  initialMeal,
  onSaved,
}: {
  initialMeal: Meal | null;
  onSaved: (meal: Meal, warnings: RecipeWarning[]) => void;
  mealTypes: MealTypeCatalog[];
  units: UnitCatalog[];
}) {
  const { t } = useI18n();
  const methods = useForm<MealFormValues>({ defaultValues: initialValues(initialMeal) });
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = methods;
  useEditorDraft(isDirty);
  const { mutate: saveMeal, isPending: saving, error: saveError, reset: resetSave } = useSaveMeal();
  const validationError =
    errors.name?.type === "validate" || errors.meal_types?.type === "validate"
      ? t("meals.form.meal_required")
      : errors.servings?.type === "validate"
        ? t("recipe.servings_error")
        : undefined;
  const error = validationError ?? (saveError ? errorMessage(saveError) : undefined);

  const submit = (form: MealFormValues) => {
    if (saving) return;
    resetSave();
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
          // Rows first, so the first focused field is a top-level one when both fail.
          for (const [key, message] of messages) {
            const field = formFieldForError(key, formIndexes);
            if (field) setError(field, { type: "server", message });
          }
          for (const [key, message] of messages) {
            const field = topLevelFields.find((name) => name === key);
            if (field) setError(field, { type: "server", message }, { shouldFocus: true });
          }
        },
      },
    );
  };

  function serverError(field: (typeof topLevelFields)[number]) {
    const fieldError = errors[field];
    return fieldError?.type === "server" ? (
      <span id={`meal-${field}-error`} role="alert" className="text-caption text-destructive">
        {fieldError.message}
      </span>
    ) : null;
  }
  const describedBy = (field: (typeof topLevelFields)[number]) =>
    errors[field]?.type === "server"
      ? `meal-${field}-error`
      : errors[field]
        ? "meal-form-error"
        : undefined;

  return (
    <FormProvider {...methods}>
      <form
        className="@container grid min-w-0 gap-md max-desktop:[&_:is(input,textarea,button)]:scroll-mb-[9rem]"
        noValidate
        onSubmit={handleSubmit(submit, () => resetSave())}
      >
        <div className="grid min-w-0 gap-md">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(5.5rem,24%)] items-start gap-xs">
            <div className="grid min-w-0 content-start gap-xs">
              <Label className="text-label grid min-w-0 gap-xs">
                {t("meals.form.name")}
                <Input
                  className="text-body h-11 min-w-0 rounded-[10px] px-sm shadow-none md:text-body"
                  maxLength={120}
                  {...register("name", { validate: (value) => !!value.trim() })}
                  aria-invalid={!!errors.name}
                  aria-describedby={describedBy("name")}
                  placeholder={t("meals.form.meal_example")}
                />
              </Label>
              {serverError("name")}
            </div>
            <div className="grid min-w-0 content-start gap-xs">
              <Label className="text-label grid min-w-0 gap-xs">
                {t("recipe.servings_label")}
                <Input
                  className="text-body h-11 min-w-0 rounded-[10px] px-sm shadow-none tabular-nums md:text-body"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="100"
                  step="1"
                  {...register("servings", {
                    validate: (value) => /^\d+$/.test(value) && +value >= 1 && +value <= 100,
                  })}
                  aria-invalid={!!errors.servings}
                  aria-describedby={describedBy("servings")}
                />
              </Label>
              {serverError("servings")}
            </div>
          </div>
          <Label className="text-label grid min-w-0 gap-xs">
            <span>
              {t("meals.form.instructions")}{" "}
              <span className="text-caption text-muted-foreground">{t("common.optional")}</span>
            </span>
            <Textarea
              className="h-auto resize-y rounded-[10px] p-sm text-body shadow-none md:text-body"
              {...register("instructions")}
              rows={3}
            />
          </Label>
          <div className="grid min-w-0 content-start gap-xs">
            <Label className="text-label grid min-w-0 gap-xs">
              <span>
                {t("meals.form.recipe_url")}{" "}
                <span className="text-caption text-muted-foreground">{t("common.optional")}</span>
              </span>
              <Input
                type="url"
                className="h-auto rounded-[10px] p-sm text-body shadow-none md:text-body"
                {...register("recipe_url")}
                aria-invalid={!!errors.recipe_url}
                aria-describedby={describedBy("recipe_url")}
                placeholder="https://..."
              />
            </Label>
            {serverError("recipe_url")}
          </div>
        </div>
        <IngredientManager units={units} />
        <div className="grid min-w-0 gap-md">
          <fieldset className="text-label grid min-w-0 gap-xs text-foreground">
            <legend className="mb-xs">{t("meals.form.meal_time")}</legend>
            <Controller
              name="meal_types"
              control={control}
              rules={{ validate: (codes) => codes.length > 0 }}
              render={({ field }) => (
                <div className="flex flex-wrap gap-xs">
                  {[...mealTypes]
                    .sort((left, right) => left.position - right.position)
                    .map(({ code }, index) => {
                      const selected = field.value.includes(code);
                      return (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="aria-pressed:surface-tertiary aria-pressed:text-foreground aria-pressed:hover:surface-tertiary aria-pressed:hover:text-foreground"
                          key={code}
                          ref={index === 0 ? field.ref : undefined}
                          onBlur={field.onBlur}
                          aria-pressed={selected}
                          aria-invalid={!!errors.meal_types}
                          aria-describedby={describedBy("meal_types")}
                          onClick={() =>
                            field.onChange(
                              selected
                                ? field.value.filter((value) => value !== code)
                                : [...field.value, code],
                            )
                          }
                        >
                          {mealTypeLabel(code)}
                        </Button>
                      );
                    })}
                </div>
              )}
            />
            {serverError("meal_types")}
          </fieldset>
          <PreferredDaysField />
          {serverError("preferred_days")}
        </div>
        <div className="sticky bottom-0 z-[5] flex flex-wrap items-center justify-end gap-x-md gap-y-xs bg-background py-xs [@media(max-height:420px)]:static">
          {error && (
            <p
              id="meal-form-error"
              role="alert"
              className="m-0 mr-auto max-w-prose text-caption wrap-anywhere text-pretty text-destructive"
            >
              {error}
            </p>
          )}
          <Button type="submit" variant="default" className="min-h-11" loading={saving}>
            {saving
              ? t("common.saving")
              : initialMeal
                ? t("meals.form.update_meal")
                : t("meals.form.save_meal")}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
