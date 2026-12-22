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
import type { IngredientRowValues } from "../../types";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { type IngredientRowErrors, normalizeName, rowIngredient } from "./ingredientDraft";
import { formatAmount, stepQuantity, validQuantity } from "./quantity";
import { RecipeEditorSheet } from "./RecipeEditorSheet";
import { RecipeStepper } from "./RecipeStepper";

const quickFractions = ["¼", "½", "⅓", "¾"];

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
  const { t } = useI18n();
  const id = useId();
  const {
    control,
    register,
    setValue,
    handleSubmit,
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
  const options = (catalog ?? []).map(({ id, name }) => ({ value: id, label: name }));
  const savedPackageUnverified =
    !catalog &&
    initialRow.unit === "package" &&
    ingredientId === initialRow.ingredient_id &&
    normalizeName(name) === normalizeName(initialRow.name);
  const packageAvailable =
    savedPackageUnverified || (!!ingredient?.package_size && !!ingredient.package_size_unit);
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
      title={adding ? t("meals.ingredient_manager.add_ingredient") : initialRow.name}
      contentRef={setDrawerContent}
      onDismiss={onDismiss}
      onRestoreFocus={onRestoreFocus}
    >
      <form
        className="flex min-w-0 flex-1 flex-col gap-sm"
        noValidate
        onSubmit={(event) => {
          event.stopPropagation();
          void handleSubmit(onDone)(event);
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
                  open={pickerOpen}
                  onOpenChange={setPickerOpen}
                  value={
                    field.value && (ingredientId || !pickerOpen)
                      ? {
                          value: ingredientId ?? `new:${normalizeName(field.value)}`,
                          label: field.value,
                        }
                      : null
                  }
                  inputValue={field.value}
                  loading={loading}
                  error={catalogError}
                  onCreate={(label) => ({ value: `new:${normalizeName(label)}`, label })}
                  onValueChange={(option) => {
                    const selected =
                      option && !option.value.startsWith("new:") ? option.value : undefined;
                    setValue("ingredient_id", selected, { shouldDirty: true });
                    field.onChange(option?.label ?? "");
                  }}
                >
                  <ComboboxInput
                    id={`${id}-name`}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      const value = event.target.value;
                      const match = options.find(
                        (option) => normalizeName(option.label) === normalizeName(value),
                      );
                      setValue("ingredient_id", match?.value, { shouldDirty: true });
                      field.onChange(value);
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
                    creatingText={t("meals.ingredient_manager.creating_option")}
                    createErrorText={t("meals.ingredient_manager.create_option_error")}
                    getStatusText={(count, canCreate) =>
                      `${t("meals.ingredient_manager.options_available", { count })}${canCreate ? ` ${t("meals.ingredient_manager.can_create_option")}` : ""}`
                    }
                    renderCreateLabel={(query) =>
                      t("meals.ingredient_manager.create_ingredient", { name: query })
                    }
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
                  validate: (value, row) =>
                    validQuantity(value) ||
                    t("meals.ingredient_manager.enter_quantity", { name: row.name }),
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
                validate: (value, row) => {
                  if (value === "package" && !packageAvailable)
                    return t("field_errors.package_size_unknown");
                  return (
                    units.some(({ code }) => code === value) ||
                    t("meals.ingredient_manager.choose_unit", { name: row.name })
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
                  aria-describedby={errorProps("unit")["aria-describedby"]}
                >
                  {[...units]
                    .sort((left, right) => left.position - right.position)
                    .filter(({ code }) => code !== "package" || packageAvailable)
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
            {fieldError("unit")}
            {ingredient?.package_size && ingredient.package_size_unit ? (
              <p className="m-0 text-caption text-muted-foreground">
                {t("recipe.package_size", {
                  package: unitLabel("package", 1, ingredient.package_name),
                  size: formatAmount(ingredient.package_size, ingredient.package_size_unit),
                })}
              </p>
            ) : (
              unit === "package" &&
              !savedPackageUnverified && (
                <p className="m-0 text-caption text-muted-foreground">
                  {ingredient
                    ? t("recipe.no_package_size", { name: ingredient.name })
                    : t("recipe.new_package")}
                </p>
              )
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
        <footer
          data-slot="ingredient-sheet-actions"
          className="mt-auto flex shrink-0 flex-wrap items-center gap-xs border-t border-secondary pt-sm"
        >
          {(!adding || ingredient) && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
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
                    <Link to={`/ingredients/${ingredient.id}/edit`} target="_blank" rel="noopener">
                      {t("ingredients.form.edit_ingredient")}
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
                      name: initialRow.name,
                    })}
                    onSelect={onRemove}
                  >
                    {t("meals.ingredient_manager.remove")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button type="submit" className="ms-auto">
            {t("meals.ingredient_manager.done")}
          </Button>
        </footer>
      </form>
    </RecipeEditorSheet>
  );
}
