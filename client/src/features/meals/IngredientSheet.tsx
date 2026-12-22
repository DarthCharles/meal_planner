import { useId, useState } from "react";

import {
  Button,
  Combobox,
  ComboboxContent,
  ComboboxInput,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  ToggleGroup,
  ToggleGroupItem,
} from "@darthcharles/greda";
import { Ellipsis } from "@darthcharles/greda/icons";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link } from "react-router";

import type { Ingredient, UnitCatalog } from "@api/types";

import { unitLabel, useI18n } from "../../i18n";
import { ingredientName } from "../../ingredientNames";
import { findIngredientByName, searchIngredients } from "../../ingredientSearch";
import type { IngredientRowValues } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { type IngredientRowErrors, rowIngredient, rowName } from "./ingredientDraft";
import { formatAmount, stepQuantity, validQuantity } from "./quantity";
import { RecipeEditorSheet, RecipeEditorSheetFooter } from "./RecipeEditorSheet";
import { RecipeStepper } from "./RecipeStepper";

const quickFractions = ["¼", "½", "⅓", "¾"];
// More rows than anyone scrolls through, and few enough to render on every keystroke.
const maxSuggestions = 50;
// Option values that no ingredient ID can equal.
const addOwn = "add-own";
const typedName = "typed-name";

export function IngredientSheet({
  initialRow,
  adding,
  catalog,
  units,
  loading,
  catalogError,
  serverErrors,
  onDismiss,
  onRestoreFocus,
  onDone,
  onRemove,
}: {
  initialRow: IngredientRowValues;
  adding: boolean;
  catalog?: Ingredient[];
  units: UnitCatalog[];
  loading: boolean;
  catalogError?: string;
  serverErrors?: IngredientRowErrors;
  onDismiss: () => void;
  onRestoreFocus: () => void;
  onDone: (row: IngredientRowValues) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const {
    control,
    register,
    setValue,
    handleSubmit,
    getValues,
    formState: { errors, dirtyFields, isDirty },
  } = useForm({ defaultValues: initialRow });
  useEditorDraft(isDirty);
  const [name, quantity, unit, ingredientId] = useWatch({
    control,
    name: ["name", "quantity", "unit", "ingredient_id"],
  });
  const [pickerContainer, setPickerContainer] = useState<HTMLDivElement | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [drawerContent, setDrawerContent] = useState<HTMLDivElement | null>(null);

  const ingredient = rowIngredient({ name, ingredient_id: ingredientId }, catalog);
  const shownName = rowName({ name, ingredient_id: ingredientId }, catalog, locale);
  const initialName = rowName(initialRow, catalog, locale);
  const matches = searchIngredients(catalog ?? [], shownName, locale).slice(0, maxSuggestions);
  const explanations = new Map(matches.map((match) => [match.ingredient.id, match.via]));
  const canAddOwn = !!catalog && !!shownName.trim() && !findIngredientByName(catalog, shownName);
  const options = matches.map((match) => ({ value: match.ingredient.id, label: match.name }));
  if (canAddOwn) {
    options.push({
      value: addOwn,
      label: t("ingredients.search.add_own", { name: shownName.trim() }),
    });
  }
  // Without the ingredients, only the API can tell how this one is bought.
  const packageMissing = !!catalog && !ingredient?.buying.package_size;
  const packageHint =
    unit === "package" && packageMissing && shownName.trim()
      ? ingredient
        ? t("recipe.no_package_size", { name: ingredientName(ingredient, locale) })
        : t("recipe.new_package")
      : undefined;

  /** A typed name that is an ingredient's takes that ingredient and its shown name. */
  function resolved(row: IngredientRowValues) {
    if (row.ingredient_id) return row;
    const match = rowIngredient(row, catalog);
    return match
      ? { ...row, ingredient_id: match.id, name: ingredientName(match, locale) }
      : { ...row, name: row.name.trim() };
  }
  const quantityLabel = t("meals.ingredient_manager.quantity");
  const down = stepQuantity(quantity, unit, -1);
  const up = stepQuantity(quantity, unit, 1);
  const setQuantity = (amount: string) =>
    setValue("quantity", amount, { shouldDirty: true, shouldValidate: true });

  function message(field: "name" | "quantity" | "unit" | "note") {
    const identityChanged = dirtyFields.name || dirtyFields.ingredient_id;
    const changed =
      dirtyFields[field] || ((field === "name" || field === "unit") && identityChanged);
    return errors[field]?.message ?? (changed ? undefined : serverErrors?.[field]);
  }

  function fieldError(field: "name" | "quantity" | "unit" | "note") {
    const text = message(field);
    return (
      text && (
        <p
          id={`${id}-${field}-error`}
          role="alert"
          className="m-0 text-caption wrap-anywhere text-destructive"
        >
          {text}
        </p>
      )
    );
  }

  const errorProps = (field: "name" | "quantity" | "unit" | "note") => ({
    "aria-invalid": !!message(field),
    "aria-describedby": message(field) ? `${id}-${field}-error` : undefined,
  });

  return (
    <RecipeEditorSheet
      title={adding ? t("meals.ingredient_manager.add_ingredient") : initialName}
      contentRef={setDrawerContent}
      onDismiss={onDismiss}
      onRestoreFocus={onRestoreFocus}
    >
      <form
        className="flex min-w-0 flex-1 flex-col gap-sm"
        noValidate
        onSubmit={(event) => {
          event.stopPropagation();
          void handleSubmit((row) => onDone(resolved(row)))(event);
        }}
      >
        <div className="grid min-w-0 gap-sm">
          <div ref={setPickerContainer} className="grid min-w-0 gap-xs">
            <Label htmlFor={`${id}-name`}>{t("meals.ingredient_manager.ingredient_name")}</Label>
            <Controller
              control={control}
              name="name"
              rules={{
                validate: (value) => !!value.trim() || t("meals.ingredient_manager.empty_name"),
              }}
              render={({ field }) => (
                <Combobox
                  options={options}
                  filter={false}
                  open={pickerOpen && !!shownName.trim()}
                  onOpenChange={setPickerOpen}
                  value={shownName ? { value: ingredientId ?? typedName, label: shownName } : null}
                  inputValue={shownName}
                  loading={loading}
                  error={catalogError}
                  onValueChange={(option) => {
                    if (!option) return;
                    const own = option.value === addOwn;
                    setValue("ingredient_id", own ? undefined : option.value, {
                      shouldDirty: true,
                    });
                    field.onChange(own ? field.value.trim() : option.label);
                  }}
                >
                  <ComboboxInput
                    id={`${id}-name`}
                    ref={field.ref}
                    onBlur={() => {
                      // Leaving the field on an ingredient's exact name picks it.
                      const row = getValues();
                      if (!row.ingredient_id && rowIngredient(row, catalog)) {
                        const { ingredient_id, name } = resolved(row);
                        setValue("ingredient_id", ingredient_id, { shouldDirty: true });
                        setValue("name", name, { shouldDirty: true });
                      }
                      field.onBlur();
                    }}
                    onChange={(event) => {
                      setValue("ingredient_id", undefined, { shouldDirty: true });
                      field.onChange(event.target.value);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.nativeEvent.isComposing &&
                        event.keyCode !== 229 &&
                        !event.currentTarget.hasAttribute("aria-activedescendant")
                      ) {
                        event.preventDefault();
                      }
                    }}
                    {...errorProps("name")}
                  />
                  <ComboboxContent
                    container={pickerContainer}
                    aria-label={t("common.ingredients")}
                    emptyText={t("meals.ingredient_manager.empty_options")}
                    loadingText={t("meals.ingredient_manager.loading_options_list")}
                    getStatusText={() =>
                      `${t("meals.ingredient_manager.options_available", { count: matches.length })}${canAddOwn ? ` ${t("meals.ingredient_manager.can_create_option")}` : ""}`
                    }
                    renderOption={(option) => {
                      const via = explanations.get(option.value);
                      return (
                        <span className="grid min-w-0 wrap-anywhere">
                          <span>{option.label}</span>
                          {via && (
                            <span className="text-caption text-muted-foreground">
                              {via.kind === "synonym"
                                ? t("ingredients.search.also_called", { name: via.text })
                                : t("ingredients.search.other_language", { name: via.text })}
                            </span>
                          )}
                        </span>
                      );
                    }}
                  />
                </Combobox>
              )}
            />
            {fieldError("name")}
          </div>
          <div className="grid gap-xs">
            <Label htmlFor={`${id}-quantity`}>{quantityLabel}</Label>
            <div className="flex flex-wrap items-center gap-x-sm gap-y-xs">
              <RecipeStepper
                fieldName={quantityLabel.toLowerCase()}
                id={`${id}-quantity`}
                autoComplete="off"
                stepDown={down === undefined ? undefined : () => setQuantity(down)}
                stepUp={up === undefined ? undefined : () => setQuantity(up)}
                {...register("quantity", {
                  validate: (value) =>
                    validQuantity(value) ||
                    t("meals.ingredient_manager.enter_quantity", { name: shownName }),
                })}
                {...errorProps("quantity")}
              />
              <div className="flex items-center gap-2xs">
                {quickFractions.map((fraction) => (
                  <Button
                    key={fraction}
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => setQuantity(fraction)}
                  >
                    {fraction}
                  </Button>
                ))}
              </div>
            </div>
            {fieldError("quantity")}
          </div>
          <fieldset className="grid min-w-0 gap-xs">
            <legend className="mb-xs text-label">{t("meals.ingredient_manager.unit")}</legend>
            <Controller
              name="unit"
              control={control}
              rules={{
                validate: (value) => {
                  if (value === "package" && packageMissing)
                    return t("field_errors.package_size_unknown");
                  return (
                    units.some(({ code }) => code === value) ||
                    t("meals.ingredient_manager.choose_unit", { name: shownName })
                  );
                },
              }}
              render={({ field }) => (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  aria-label={t("meals.ingredient_manager.unit")}
                  value={field.value}
                  onValueChange={(value) => {
                    if (value) field.onChange(value);
                  }}
                  aria-describedby={
                    packageHint ? `${id}-unit-error` : errorProps("unit")["aria-describedby"]
                  }
                >
                  {[...units]
                    .sort((left, right) => left.position - right.position)
                    .map(({ code }, index) => (
                      <ToggleGroupItem
                        key={code}
                        value={code}
                        ref={index === 0 ? field.ref : undefined}
                        onBlur={field.onBlur}
                      >
                        {unitLabel(code)}
                      </ToggleGroupItem>
                    ))}
                </ToggleGroup>
              )}
            />
            {packageHint ? (
              <p
                id={`${id}-unit-error`}
                role={message("unit") ? "alert" : undefined}
                className={`m-0 text-caption wrap-anywhere ${message("unit") ? "text-destructive" : "text-muted-foreground"}`}
              >
                {packageHint}
              </p>
            ) : (
              fieldError("unit")
            )}
            {ingredient?.buying.package_size && ingredient.buying.package_size_unit && (
              <p className="m-0 text-caption text-muted-foreground">
                {t("recipe.package_size", {
                  package: unitLabel("package", 1, ingredient.buying.package_name),
                  size: formatAmount(
                    ingredient.buying.package_size,
                    ingredient.buying.package_size_unit,
                  ),
                })}
              </p>
            )}
          </fieldset>
          <div className="grid gap-xs">
            <Label htmlFor={`${id}-note`}>{t("meals.ingredient_manager.preparation_note")}</Label>
            <Input
              id={`${id}-note`}
              placeholder={t("meals.ingredient_manager.note_optional")}
              {...register("note")}
              {...errorProps("note")}
            />
            {fieldError("note")}
          </div>
        </div>
        <RecipeEditorSheetFooter>
          {(!adding || ingredient) && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label={t("meals.ingredient_manager.more_actions")}
                >
                  <Ellipsis aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                container={drawerContent}
                collisionBoundary={drawerContent ?? []}
                side="top"
                align="start"
              >
                {ingredient && (
                  <DropdownMenuItem asChild>
                    <Link
                      to={`/ingredients?ingredient=${ingredient.id}`}
                      target="_blank"
                      rel="noopener"
                    >
                      {t("meals.ingredient_manager.see_ingredient")}
                      <span className="sr-only">
                        {" "}
                        {t("meals.ingredient_manager.opens_in_new_tab")}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                )}
                {!adding && (
                  <DropdownMenuItem
                    variant="destructive"
                    aria-label={t("meals.ingredient_manager.remove_ingredient", {
                      name: initialName,
                    })}
                    onSelect={onRemove}
                  >
                    {t("meals.ingredient_manager.remove")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </RecipeEditorSheetFooter>
      </form>
    </RecipeEditorSheet>
  );
}
