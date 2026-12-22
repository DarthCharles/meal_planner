import { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  RadioGroup,
  RadioGroupItem,
} from "@darthcharles/greda";
import { ChevronDown } from "@darthcharles/greda/icons";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link } from "react-router";

import type { Ingredient } from "@api/types";

import { isApiError, refusedMealIds } from "../../api";
import { PreviewActions } from "../../components/PreviewActions";
import { unitLabel, useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import type { BuyingFormValues } from "../../types";
import { useDiscardGuard } from "../navigation/useDiscardGuard";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import {
  buyingChoices,
  buyingFormValues,
  buyingPayload,
  guessedWeights,
  packageNames,
  packageSizeUnits,
  validBuyingNumber,
} from "./buying";
import { useSaveBuying } from "./queries";
import { FieldError, SelectField } from "./SelectField";
import { TextField } from "./TextField";

const weights = [
  { field: "grams_per_cup", measure: "cup" },
  { field: "grams_per_piece", measure: "piece" },
] as const;
type WeightField = (typeof weights)[number]["field"];

// The API names the question `buy_by`; the form calls it `choice`.
const formFields = [
  ["buy_by", "choice"],
  ["package_name", "package_name"],
  ["package_size", "package_size"],
  ["package_size_unit", "package_size_unit"],
  ["brand", "brand"],
  ["grams_per_cup", "grams_per_cup"],
  ["grams_per_piece", "grams_per_piece"],
] as const;

/** "How do you buy it?" for one ingredient, with Save docked under the questions. */
export function BuyingForm({ ingredient }: { ingredient: Ingredient }) {
  const { t, locale } = useI18n();
  const titleId = useId();
  const formId = useId();
  const [weightsOpen, setWeightsOpen] = useState(false);
  // The weights whose input shows in place of the line that states them.
  const [changing, setChanging] = useState<Partial<Record<WeightField, boolean>>>({});
  const [saved, setSaved] = useState(false);
  const { previewLink } = useWorkspaceNavigation();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<BuyingFormValues>({
    values: buyingFormValues(ingredient.buying),
    resetOptions: { keepDirtyValues: true },
  });
  const choice = useWatch({ control, name: "choice" });
  const {
    mutate: saveBuying,
    isPending: saving,
    isSuccess,
    error: saveError,
  } = useSaveBuying(ingredient.id);
  // Saving disables the controls, which drops the focus: it goes back to Save,
  // or to the message of a save that failed. A refused field takes it itself.
  const saveButton = useRef<HTMLButtonElement>(null);
  const failure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isSuccess) saveButton.current?.focus();
  }, [isSuccess]);
  useEffect(() => {
    if (!saveError || isApiError(saveError, "validation_failed")) return;
    failure.current?.scrollIntoView({ block: "nearest" });
    failure.current?.focus({ preventScroll: true });
  }, [saveError]);

  // Read at navigation time: a save makes the form clean before the next render.
  const dirty = useRef(false);
  dirty.current = isDirty;
  useDiscardGuard(
    useCallback(() => dirty.current, []),
    ({ currentLocation, nextLocation }) => {
      const current = new URLSearchParams(currentLocation.search);
      const next = new URLSearchParams(nextLocation.search);
      return (
        currentLocation.pathname !== nextLocation.pathname ||
        ["ingredient", "meal"].some((key) => current.get(key) !== next.get(key))
      );
    },
  );

  useEffect(() => {
    if (!saveError) return;
    const messages = fieldErrorMessages(saveError);
    for (const [key, field] of formFields) {
      if (messages[key]) setError(field, { type: "server", message: messages[key] });
    }
    const refusedWeights = weights.filter(({ field }) => messages[field]);
    if (refusedWeights.length > 0) {
      setChanging((current) => ({
        ...current,
        ...Object.fromEntries(refusedWeights.map(({ field }) => [field, true])),
      }));
    }
    const first = formFields.find(([key]) => messages[key])?.[1];
    if (first?.startsWith("grams_")) setWeightsOpen(true);
    // The field may first render, or its section open, with this update.
    if (first) requestAnimationFrame(() => setFocus(first));
  }, [saveError, setError, setFocus]);

  const refused = isApiError(saveError, "used_in_packages")
    ? ingredient.meals.filter(({ id }) => refusedMealIds(saveError).includes(id))
    : [];
  const formError =
    saveError && !isApiError(saveError, "validation_failed") ? errorMessage(saveError) : undefined;

  const positive = (value: string) =>
    !value.trim() || validBuyingNumber(value) || t("ingredients.buying.number_error");
  const packageRule = (message: string) => (value: string, values: BuyingFormValues) =>
    values.choice !== "package" || !!value.trim() || message;

  const submit = (values: BuyingFormValues) => {
    if (saving) return;
    setSaved(false);
    saveBuying(buyingPayload(values, ingredient.buying), {
      onSuccess: (updated) => {
        dirty.current = false;
        // Replace what was typed with what was saved, such as trimmed text.
        reset(buyingFormValues(updated.buying), { keepDirtyValues: false });
        setChanging({});
        setSaved(true);
      },
    });
  };

  const packageFields = (
    <div className="@container">
      <div className="grid min-w-0 grid-cols-2 gap-sm @min-[17rem]:grid-cols-[1.2fr_0.8fr_0.8fr]">
        <div className="col-span-2 min-w-0 @min-[17rem]:col-span-1">
          <Controller
            name="package_name"
            control={control}
            rules={{ validate: packageRule(t("ingredients.buying.package_name_required")) }}
            render={({ field, fieldState }) => (
              <SelectField
                label={t("ingredients.buying.package_name")}
                value={field.value}
                placeholder={t("ingredients.buying.choose")}
                onChange={field.onChange}
                inputRef={field.ref}
                disabled={saving}
                error={fieldState.error?.message}
                options={packageNames.map((name) => {
                  const label = unitLabel("package", 1, name);
                  return { value: name, label: label.charAt(0).toUpperCase() + label.slice(1) };
                })}
              />
            )}
          />
        </div>
        <TextField
          label={t("ingredients.buying.package_size")}
          error={errors.package_size?.message}
        >
          {(describedBy) => (
            <Input
              className="min-w-0 tabular-nums"
              inputMode="decimal"
              disabled={saving}
              aria-invalid={!!errors.package_size}
              aria-describedby={describedBy}
              {...register("package_size", {
                validate: (value, values) =>
                  values.choice !== "package" ||
                  (value.trim() ? positive(value) : t("ingredients.buying.package_size_required")),
              })}
            />
          )}
        </TextField>
        <Controller
          name="package_size_unit"
          control={control}
          rules={{ validate: packageRule(t("ingredients.buying.package_unit_required")) }}
          render={({ field, fieldState }) => (
            <SelectField
              label={t("ingredients.buying.package_size_unit")}
              value={field.value}
              placeholder={t("ingredients.buying.choose")}
              onChange={field.onChange}
              inputRef={field.ref}
              disabled={saving}
              error={fieldState.error?.message}
              options={packageSizeUnits.map((unit) => ({ value: unit, label: unitLabel(unit) }))}
            />
          )}
        />
      </div>
    </div>
  );

  return (
    <form
      id={formId}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={handleSubmit(submit, (invalid) => {
        setSaved(false);
        if (invalid.grams_per_cup || invalid.grams_per_piece) setWeightsOpen(true);
      })}
    >
      <div className="-mx-2xs min-h-0 flex-1 space-y-sm overflow-y-auto overscroll-contain px-2xs py-2xs">
        <h3 id={titleId} className="text-subtitle">
          {t("ingredients.buying.title")}
        </h3>
        <Controller
          name="choice"
          control={control}
          render={({ field }) => (
            <RadioGroup
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              disabled={saving}
              aria-labelledby={titleId}
              className="grid gap-xs"
            >
              {buyingChoices.map((code) => (
                <div
                  key={code}
                  className={`rounded-lg border ${
                    field.value === code ? "border-action" : "border-secondary"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-sm px-md py-sm">
                    <RadioGroupItem
                      value={code}
                      aria-labelledby={`${formId}-${code}`}
                      aria-describedby={`${formId}-${code}-help`}
                      className="mt-2xs shrink-0"
                    />
                    <span className="min-w-0">
                      <span id={`${formId}-${code}`} className="block text-label">
                        {t(`reference.buy_by.${code}`)}
                      </span>
                      <span
                        id={`${formId}-${code}-help`}
                        className="block text-caption text-muted-foreground"
                      >
                        {t(`reference.buy_by_help.${code}`)}
                      </span>
                    </span>
                  </label>
                  {code === "package" && field.value === code && (
                    <div className="px-md pb-sm">{packageFields}</div>
                  )}
                </div>
              ))}
            </RadioGroup>
          )}
        />
        <FieldError id={`${formId}-choice-error`} message={errors.choice?.message} />
        {choice !== "" && choice !== "omit" && (
          <TextField label={t("ingredients.buying.brand")} error={errors.brand?.message}>
            {(describedBy) => (
              <Input
                maxLength={120}
                disabled={saving}
                aria-invalid={!!errors.brand}
                aria-describedby={describedBy}
                {...register("brand")}
              />
            )}
          </TextField>
        )}
        <Collapsible
          open={weightsOpen}
          onOpenChange={setWeightsOpen}
          className="border-t border-secondary pt-xs"
        >
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" className="group w-full justify-between">
              {t("ingredients.buying.typical_weights")}
              <ChevronDown aria-hidden="true" className="size-4 group-aria-expanded:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          {/* Stays mounted so its fields keep validating while it is closed. */}
          <CollapsibleContent forceMount className="space-y-sm pt-xs data-[state=closed]:hidden">
            <p className="text-caption text-muted-foreground">
              {t("ingredients.buying.typical_help")}
            </p>
            {weights.map(({ field, measure }) => {
              const typical = Number(ingredient[field] ?? guessedWeights[field]);
              const own = ingredient.buying[field];
              if (!changing[field]) {
                const source =
                  own !== null ? "own" : ingredient[field] === null ? "guess" : "known";
                return (
                  <div key={field} className="flex items-center justify-between gap-sm">
                    <p className="m-0 min-w-0 text-body">
                      {t(`ingredients.buying.${measure}.${source}`, {
                        grams: Number(own ?? typical),
                      })}
                    </p>
                    <Button
                      type="button"
                      variant="link"
                      className="shrink-0"
                      disabled={saving}
                      aria-label={t(`ingredients.buying.${measure}.change`)}
                      onClick={() => {
                        setChanging((current) => ({ ...current, [field]: true }));
                        requestAnimationFrame(() => setFocus(field));
                      }}
                    >
                      {t("ingredients.buying.change")}
                    </Button>
                  </div>
                );
              }
              return (
                <TextField
                  key={field}
                  label={t(`ingredients.buying.${measure}.label`)}
                  description={t("ingredients.buying.blank_weight", { grams: typical })}
                  error={errors[field]?.message}
                >
                  {(describedBy) => (
                    <Input
                      className="tabular-nums"
                      inputMode="decimal"
                      placeholder={String(typical)}
                      disabled={saving}
                      aria-invalid={!!errors[field]}
                      aria-describedby={describedBy}
                      {...register(field, { validate: positive })}
                    />
                  )}
                </TextField>
              );
            })}
          </CollapsibleContent>
        </Collapsible>
        {formError && (
          <div ref={failure} tabIndex={-1} className="rounded-sm">
            <p role="alert" className="text-caption wrap-anywhere text-destructive">
              {formError}
            </p>
            {refused.length > 0 && (
              <div className="text-body">
                <p>{t("ingredients.buying.used_in")}</p>
                <ul className="list-none">
                  {[...refused]
                    .sort((left, right) => left.name.localeCompare(right.name, locale))
                    .map(({ id, name }) => (
                      <li key={id}>
                        <Button asChild variant="link" className="h-auto whitespace-normal">
                          <Link {...previewLink({ ingredient: ingredient.id, meal: id, name })}>
                            {name}
                          </Link>
                        </Button>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      <PreviewActions
        feedback={
          saved &&
          !isDirty && (
            <p role="status" className="m-0 mr-auto text-caption">
              {t("ingredients.buying.saved")}
            </p>
          )
        }
      >
        <Button
          ref={saveButton}
          type="submit"
          size="lg"
          loading={saving}
          disabled={choice === "" && !isDirty && !isSuccess}
        >
          {saving ? t("common.saving") : t("common.save")}
        </Button>
      </PreviewActions>
    </form>
  );
}
