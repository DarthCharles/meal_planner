import { useRef, useState } from "react";

import { Badge, Button, Label, ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";
import {
  Controller,
  type FieldErrors,
  useController,
  useForm,
  useFormContext,
  useWatch,
} from "react-hook-form";

import type { MealTypeCatalog } from "@api/types";

import { useI18n } from "../../i18n";
import type { MealFormValues } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { mealTypeColorClassName, mealTypeLabel } from "./mealTypes";
import { preferredDaysLabel } from "./preferredDays";
import { PreferredDaysField } from "./PreferredDaysField";
import { RecipeEditorSheet, RecipeEditorSheetFooter } from "./RecipeEditorSheet";
import { RecipeStepper } from "./RecipeStepper";

type PlanValues = Pick<MealFormValues, "servings" | "meal_types" | "preferred_days">;
function selectedMealTypes(orderedTypes: MealTypeCatalog[], selected: string[]) {
  return orderedTypes.map(({ code }) => code).filter((code) => selected.includes(code));
}

const planFields = ["servings", "meal_types", "preferred_days"] as const;

function validServings(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 100;
}

export function RecipePlanField({
  mealTypes,
  disabled,
}: {
  mealTypes: MealTypeCatalog[];
  disabled: boolean;
}) {
  const { t } = useI18n();
  const {
    control,
    setValue,
    clearErrors,
    formState: { errors },
  } = useFormContext<MealFormValues>();
  const editButton = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const { field: servings } = useController({
    name: "servings",
    control,
    rules: { validate: (value) => validServings(value) || t("recipe.servings_error") },
  });
  const { field: types } = useController({
    name: "meal_types",
    control,
    rules: { validate: (value) => !!value.length || t("meals.form.meal_time_required") },
  });
  const { field: days } = useController({ name: "preferred_days", control });
  const invalid = planFields.some((field) => errors[field]);
  const orderedTypes = [...mealTypes].sort((left, right) => left.position - right.position);
  const plan = {
    servings: servings.value,
    meal_types: selectedMealTypes(orderedTypes, types.value),
    preferred_days: days.value,
  };

  return (
    <div className="grid gap-2xs">
      <div
        data-slot="recipe-plan-summary"
        className="flex min-h-12 min-w-0 items-center justify-between gap-xs rounded-md surface-secondary px-sm py-2xs"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-xs gap-y-2xs">
          {orderedTypes
            .filter(({ code }) => types.value.includes(code))
            .map(({ code }) => (
              <Badge
                key={code}
                variant="secondary"
                className={`whitespace-normal ${mealTypeColorClassName(code)}`}
              >
                {mealTypeLabel(code)}
              </Badge>
            ))}
          <span className="text-caption wrap-anywhere text-secondary">
            {!!types.value.length && <span aria-hidden="true">· </span>}
            {preferredDaysLabel(days.value)}
          </span>
          {validServings(servings.value) && (
            <span className="text-caption text-secondary">
              <span aria-hidden="true">· </span>
              {t("meals.form.serves", { count: Number(servings.value) })}
            </span>
          )}
        </div>
        <Button
          ref={(button) => {
            editButton.current = button;
            servings.ref(button);
            types.ref(button);
            days.ref(button);
          }}
          type="button"
          variant="link"
          size="sm"
          disabled={disabled}
          aria-label={t("meals.form.edit_plan")}
          aria-haspopup="dialog"
          aria-describedby={invalid ? "recipe-plan-errors" : undefined}
          onClick={() => setOpen(true)}
        >
          {t("meals.form.edit_plan_action")}
        </Button>
      </div>
      {invalid && (
        <div id="recipe-plan-errors" role="alert" className="grid text-caption text-destructive">
          {planFields.map(
            (field) => errors[field]?.message && <span key={field}>{errors[field]?.message}</span>,
          )}
        </div>
      )}
      {open && (
        <PlanSheet
          plan={plan}
          mealTypes={orderedTypes}
          serverErrors={errors}
          onDone={(draft) => {
            for (const field of planFields) {
              if (JSON.stringify(draft[field]) === JSON.stringify(plan[field])) continue;
              setValue(field, draft[field], { shouldDirty: true });
              clearErrors(field);
            }
            setOpen(false);
          }}
          onDismiss={() => setOpen(false)}
          onRestoreFocus={() => editButton.current?.focus({ preventScroll: true })}
        />
      )}
    </div>
  );
}

function PlanSheet({
  plan,
  mealTypes,
  serverErrors,
  onDone,
  onDismiss,
  onRestoreFocus,
}: {
  plan: PlanValues;
  mealTypes: MealTypeCatalog[];
  serverErrors: FieldErrors<PlanValues>;
  onDone: (plan: PlanValues) => void;
  onDismiss: () => void;
  onRestoreFocus: () => void;
}) {
  const { t } = useI18n();
  const {
    control,
    register,
    setValue,
    handleSubmit,
    formState: { dirtyFields, errors, isDirty },
  } = useForm({ defaultValues: plan });
  useEditorDraft(isDirty);
  const servings = useWatch({ control, name: "servings" });
  const servingsLabel = t("recipe.servings_label");
  const count = validServings(servings) ? Number(servings) : 0;
  const setServings = (next: number) =>
    setValue("servings", String(next), { shouldDirty: true, shouldValidate: true });

  const message = (field: keyof PlanValues) =>
    errors[field]?.message ?? (!dirtyFields[field] ? serverErrors[field]?.message : undefined);

  return (
    <RecipeEditorSheet
      title={t("meals.form.edit_plan")}
      onDismiss={onDismiss}
      onRestoreFocus={onRestoreFocus}
    >
      <form
        className="flex min-w-0 flex-1 flex-col gap-md"
        noValidate
        onSubmit={(event) => {
          event.stopPropagation();
          void handleSubmit(onDone)(event);
        }}
      >
        <div className="grid gap-xs">
          <Label htmlFor="recipe-plan-servings">{servingsLabel}</Label>
          <RecipeStepper
            id="recipe-plan-servings"
            fieldName={servingsLabel.toLowerCase()}
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            stepDown={count > 1 ? () => setServings(count - 1) : undefined}
            stepUp={count < 100 ? () => setServings(count + 1) : undefined}
            {...register("servings", {
              validate: (value) => validServings(value) || t("recipe.servings_error"),
            })}
            aria-invalid={!!message("servings")}
            aria-describedby={message("servings") ? "recipe-servings-error" : undefined}
          />
          {message("servings") && (
            <p
              id="recipe-servings-error"
              role="alert"
              className="m-0 text-caption text-destructive"
            >
              {message("servings")}
            </p>
          )}
        </div>
        <fieldset className="grid gap-xs">
          <legend className="mb-xs text-label">{t("meals.form.meal_time")}</legend>
          <Controller
            name="meal_types"
            control={control}
            rules={{ validate: (value) => !!value.length || t("meals.form.meal_time_required") }}
            render={({ field }) => (
              <ToggleGroup
                type="multiple"
                variant="outline"
                size="sm"
                value={field.value}
                onValueChange={(selected) => field.onChange(selectedMealTypes(mealTypes, selected))}
                aria-describedby={message("meal_types") ? "recipe-meal-times-error" : undefined}
              >
                {mealTypes.map(({ code }, index) => (
                  <ToggleGroupItem
                    key={code}
                    value={code}
                    ref={index === 0 ? field.ref : undefined}
                    onBlur={field.onBlur}
                  >
                    {mealTypeLabel(code)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />
          {message("meal_types") && (
            <p
              id="recipe-meal-times-error"
              role="alert"
              className="m-0 text-caption text-destructive"
            >
              {message("meal_types")}
            </p>
          )}
        </fieldset>
        <Controller
          name="preferred_days"
          control={control}
          render={({ field }) => (
            <PreferredDaysField
              value={field.value}
              onChange={field.onChange}
              error={message("preferred_days")}
            />
          )}
        />
        <RecipeEditorSheetFooter />
      </form>
    </RecipeEditorSheet>
  );
}
