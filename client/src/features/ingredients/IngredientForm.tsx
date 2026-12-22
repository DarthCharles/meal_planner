import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";

import {
  Button,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@darthcharles/greda";
import { Controller, useForm, useWatch } from "react-hook-form";

import type { Ingredient, ShoppingCategoryCatalog } from "@api/types";

import { isApiError } from "../../api";
import { ActionBar } from "../../components/ActionBar";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { unitLabel, useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { IngredientFormValues, MergeWarning } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import {
  buyByCodes,
  ingredientFields,
  ingredientFormValues,
  ingredientPayload,
  packageNames,
  packageSizeUnits,
  validBuyingNumber,
} from "./buyingFields";
import { IngredientMerge } from "./IngredientMerge";
import { useDeleteIngredient, useSaveIngredient, useShoppingCategories } from "./queries";

// Radix Select items cannot hold an empty value.
const NONE = "none";

export function IngredientForm(props: {
  ingredient?: Ingredient;
  focusCategory?: boolean;
  close: () => void;
  onSaved?: () => void;
  onCreated?: (ingredient: Ingredient) => void;
  onMerged?: (target: Ingredient, source: string, warnings: MergeWarning[]) => void;
}) {
  const { t } = useI18n();
  const { data: categories, isPending, error, refetch, isFetching } = useShoppingCategories();
  if (isPending && !error) return <p role="status">{t("shopping_list.loading_categories")}</p>;
  if (!categories)
    return (
      <div>
        <p role="alert">{errorMessage(error)}</p>
        <Button disabled={isFetching} onClick={() => void refetch()}>
          {t("common.try_again")}
        </Button>
      </div>
    );
  return <IngredientFormContent {...props} categories={categories} />;
}

function SelectField({
  label,
  value,
  onChange,
  options,
  disabled,
  error,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled: boolean;
  error?: string;
  inputRef?: (instance: HTMLButtonElement | null) => void;
}) {
  const id = useId();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setContainer} className="grid min-w-0 content-start gap-xs">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          ref={inputRef}
          type="button"
          className="h-auto w-full min-w-0 whitespace-normal text-left"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="m-0 text-caption text-destructive">
      {message}
    </p>
  ) : null;
}

function TextField({
  label,
  description,
  error,
  children,
}: {
  label: ReactNode;
  description?: string;
  error?: string;
  children: (describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const describedBy = [error && id, description && descriptionId].filter(Boolean).join(" ");
  return (
    <div className="grid min-w-0 content-start gap-xs">
      <Label className="grid min-w-0 gap-xs">
        {label}
        {children(describedBy || undefined)}
      </Label>
      {description && (
        <p id={descriptionId} className="m-0 text-caption text-muted-foreground">
          {description}
        </p>
      )}
      <FieldError id={id} message={error} />
    </div>
  );
}

function IngredientFormContent({
  ingredient,
  focusCategory,
  close,
  onSaved = close,
  categories,
  onCreated,
  onMerged,
}: {
  ingredient?: Ingredient;
  focusCategory?: boolean;
  close: () => void;
  onSaved?: () => void;
  categories: ShoppingCategoryCatalog[];
  onCreated?: (ingredient: Ingredient) => void;
  onMerged?: (target: Ingredient, source: string, warnings: MergeWarning[]) => void;
}) {
  const { t } = useI18n();
  const formId = useId();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [saved, setSaved] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<IngredientFormValues>({ defaultValues: ingredientFormValues(ingredient) });
  useEditorDraft(isDirty);
  useEffect(() => {
    if (focusCategory) setFocus("shopping_category");
  }, [focusCategory, setFocus]);
  const buyBy = useWatch({ control, name: "buy_by" });
  const {
    mutate: saveIngredient,
    isPending: saving,
    error: saveError,
    reset: resetSave,
  } = useSaveIngredient();
  const {
    mutate: deleteIngredient,
    isPending: deleting,
    error: deleteError,
    reset: resetDelete,
  } = useDeleteIngredient(() => {
    if (mounted.current) onSaved();
  });
  const busy = saving || deleting;
  const formError =
    saveError && !isApiError(saveError, "validation_failed") ? errorMessage(saveError) : undefined;
  useEffect(() => {
    if (!saveError) return;
    const messages = fieldErrorMessages(saveError);
    const first = ingredientFields.find((field) => messages[field]);
    for (const field of ingredientFields) {
      const message = messages[field];
      if (message) setError(field, { type: "server", message });
    }
    // The fields are enabled again when the mutation's error reaches the form.
    if (first) setFocus(first);
  }, [saveError, setError, setFocus]);
  const numberRules = {
    validate: (value: string) =>
      !value.trim() || validBuyingNumber(value) || t("ingredients.buying.number_error"),
  };

  const submit = (values: IngredientFormValues) => {
    if (busy) return;
    resetDelete();
    saveIngredient(
      { id: ingredient?.id, values: ingredientPayload(values) },
      {
        onSuccess: (savedIngredient) => {
          reset(ingredientFormValues(savedIngredient));
          setSaved(true);
          if (!ingredient) onCreated?.(savedIngredient);
        },
      },
    );
  };

  return (
    <div className="grid min-w-0 gap-lg">
      <form
        id={formId}
        noValidate
        className="min-w-0 space-y-md [@media(min-height:421px)]:[&_:is(input,button)]:scroll-mb-[calc(8rem+env(safe-area-inset-bottom))]"
        onSubmit={handleSubmit(submit, () => {
          resetSave();
          resetDelete();
        })}
      >
        <TextField
          label={t("ingredients.form.name")}
          description={ingredient ? t("ingredients.form.rename_ingredient_help") : undefined}
          error={errors.name?.message}
        >
          {(describedBy) => (
            <Input
              {...register("name", {
                validate: (value) => !!value.trim() || t("ingredients.form.ingredient_required"),
              })}
              disabled={busy}
              aria-invalid={!!errors.name}
              aria-describedby={describedBy}
              placeholder={t("ingredients.form.ingredient_example")}
            />
          )}
        </TextField>
        <Controller
          name="shopping_category"
          control={control}
          render={({ field, fieldState }) => (
            <SelectField
              label={t("ingredients.form.shopping_category")}
              value={field.value}
              onChange={field.onChange}
              inputRef={field.ref}
              disabled={busy}
              error={fieldState.error?.message}
              options={[...categories]
                .sort((left, right) => left.position - right.position)
                .map(({ code }) => ({
                  value: code,
                  label: t(`reference.shopping_categories.${code}`),
                }))}
            />
          )}
        />
        <fieldset className="grid min-w-0 gap-md rounded-lg border border-primary bg-muted/50 p-md tablet:p-lg">
          <legend className="px-2xs text-subtitle">{t("ingredients.buying.title")}</legend>
          <Controller
            name="buy_by"
            control={control}
            render={({ field, fieldState }) => (
              <SelectField
                label={t("ingredients.buying.buy_by")}
                value={field.value}
                onChange={field.onChange}
                inputRef={field.ref}
                disabled={busy}
                error={fieldState.error?.message}
                options={buyByCodes.map((code) => ({
                  value: code,
                  label: t(`reference.buy_by.${code}`),
                }))}
              />
            )}
          />
          <Controller
            name="package_name"
            control={control}
            rules={{
              validate: (value, values) =>
                values.buy_by !== "package" ||
                !!value ||
                t("ingredients.buying.package_name_required"),
              deps: ["buy_by"],
            }}
            render={({ field, fieldState }) => (
              <SelectField
                label={t(
                  buyBy === "package"
                    ? "ingredients.buying.package_name"
                    : "ingredients.buying.package_name_optional",
                )}
                value={field.value || NONE}
                onChange={(value) => field.onChange(value === NONE ? "" : value)}
                inputRef={field.ref}
                disabled={busy}
                error={fieldState.error?.message}
                options={[
                  { value: NONE, label: t("ingredients.buying.no_package") },
                  ...packageNames.map((name) => ({
                    value: name,
                    label: unitLabel("package", 1, name),
                  })),
                ]}
              />
            )}
          />
          <div className="grid min-w-0 gap-sm tablet:grid-cols-2">
            <TextField
              label={t("ingredients.buying.package_size")}
              error={errors.package_size?.message}
            >
              {(describedBy) => (
                <Input
                  className="tabular-nums"
                  inputMode="decimal"
                  disabled={busy}
                  {...register("package_size", {
                    validate: (value, values) =>
                      value.trim()
                        ? numberRules.validate(value)
                        : !values.package_size_unit || t("ingredients.buying.size_and_unit"),
                    deps: ["package_size_unit"],
                  })}
                  aria-invalid={!!errors.package_size}
                  aria-describedby={describedBy}
                />
              )}
            </TextField>
            <Controller
              name="package_size_unit"
              control={control}
              rules={{
                validate: (value, values) =>
                  !values.package_size.trim() || !!value || t("ingredients.buying.size_and_unit"),
              }}
              render={({ field, fieldState }) => (
                <SelectField
                  label={t("ingredients.buying.package_size_unit")}
                  value={field.value || NONE}
                  onChange={(value) => field.onChange(value === NONE ? "" : value)}
                  inputRef={field.ref}
                  disabled={busy}
                  error={fieldState.error?.message}
                  options={[
                    { value: NONE, label: t("ingredients.buying.no_unit") },
                    ...packageSizeUnits.map((unit) => ({ value: unit, label: unitLabel(unit) })),
                  ]}
                />
              )}
            />
          </div>
          <p className="m-0 text-caption text-muted-foreground">
            {t("ingredients.buying.package_help")}
          </p>
          <div className="grid min-w-0 gap-sm tablet:grid-cols-2">
            <TextField
              label={t("ingredients.buying.grams_per_piece")}
              error={errors.grams_per_piece?.message}
            >
              {(describedBy) => (
                <Input
                  className="tabular-nums"
                  inputMode="decimal"
                  disabled={busy}
                  {...register("grams_per_piece", numberRules)}
                  aria-invalid={!!errors.grams_per_piece}
                  aria-describedby={describedBy}
                />
              )}
            </TextField>
            <TextField
              label={t("ingredients.buying.grams_per_ml")}
              error={errors.grams_per_ml?.message}
            >
              {(describedBy) => (
                <Input
                  className="tabular-nums"
                  inputMode="decimal"
                  disabled={busy}
                  {...register("grams_per_ml", numberRules)}
                  aria-invalid={!!errors.grams_per_ml}
                  aria-describedby={describedBy}
                />
              )}
            </TextField>
          </div>
          <p className="m-0 text-caption text-muted-foreground">
            {t("ingredients.buying.conversion_help")}
          </p>
          <Controller
            name="omit_from_shopping_list"
            control={control}
            render={({ field, fieldState }) => (
              <div className="grid gap-xs">
                <Label className="flex min-h-11 items-center gap-sm">
                  <Checkbox
                    ref={field.ref}
                    checked={field.value}
                    disabled={busy}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                  {t("ingredients.buying.omit")}
                </Label>
                <FieldError id={`${formId}-omit-error`} message={fieldState.error?.message} />
              </div>
            )}
          />
        </fieldset>

        <ActionBar pageFooter={!ingredient}>
          <ResponsiveActions
            feedback={
              <>
                {formError && (
                  <p
                    role="alert"
                    className="m-0 mr-auto max-w-prose text-caption wrap-anywhere text-destructive"
                  >
                    {formError}
                  </p>
                )}
                {saved && !isDirty && (
                  <p role="status" className="m-0 mr-auto text-caption">
                    {t("ingredients.form.saved")}
                  </p>
                )}
              </>
            }
          >
            {!ingredient && (
              <Button type="button" variant="ghost" size="lg" onClick={close}>
                {t("common.cancel")}
              </Button>
            )}
            <Button type="submit" size="lg" loading={saving} disabled={deleting}>
              {saving ? t("common.saving") : t("ingredients.form.save_ingredient")}
            </Button>
          </ResponsiveActions>
        </ActionBar>
      </form>

      {ingredient && (
        <IngredientMerge ingredient={ingredient} disabled={busy || isDirty} onMerged={onMerged} />
      )}

      {ingredient && (
        <div className="grid justify-items-start gap-xs border-t border-primary pt-md">
          {deleteError && (
            <p role="alert" className="m-0 text-sm text-destructive">
              {errorMessage(deleteError)}
            </p>
          )}
          {ingredient.meals.length === 0 ? (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                resetSave();
                deleteIngredient(ingredient.id);
              }}
            >
              {deleting ? t("ingredients.form.deleting") : t("ingredients.form.delete_ingredient")}
            </Button>
          ) : (
            <p className="m-0 text-caption text-muted-foreground">
              {t("ingredients.form.delete_in_use")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
