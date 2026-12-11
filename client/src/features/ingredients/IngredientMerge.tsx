import { useId, useState } from "react";

import {
  Button,
  Combobox,
  ComboboxContent,
  ComboboxInput,
  type ComboboxOption,
  Label,
} from "@darthcharles/greda";

import type { Ingredient } from "@api/types";

import { isApiError } from "../../api";
import { useDialog } from "../../components/dialog/useDialog";
import { formatList, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import type { MergeWarning } from "../../types";
import { useIngredients } from "../meals/queries";
import { useMergeIngredient } from "./queries";

/** Moves every recipe row of this ingredient to another one, then deletes this one. */
export function IngredientMerge({
  ingredient,
  disabled,
  onMerged,
}: {
  ingredient: Ingredient;
  disabled: boolean;
  onMerged?: (target: Ingredient, source: string, warnings: MergeWarning[]) => void;
}) {
  const { t } = useI18n();
  const inputId = useId();
  const { openDialog } = useDialog();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [target, setTarget] = useState<ComboboxOption | null>(null);
  const { data: catalog, isPending: loading, error: catalogError } = useIngredients();
  const {
    mutate: merge,
    isPending: merging,
    error,
    reset,
  } = useMergeIngredient(ingredient.id, ({ data, warnings }) =>
    onMerged?.(data, ingredient.name, warnings),
  );
  const options = (catalog ?? [])
    .filter((item) => item.id !== ingredient.id)
    .map((item) => ({ value: item.id, label: item.name }));
  const blockedMeals =
    isApiError(error, "package_size_required") && Array.isArray(error.details.meal_ids)
      ? ingredient.meals.filter((meal) => (error.details.meal_ids as unknown[]).includes(meal.id))
      : [];

  function confirm(button: HTMLButtonElement) {
    if (!target) return;
    const into = target;
    openDialog({
      title: () =>
        t("ingredients.merge.confirm_title", { source: ingredient.name, target: into.label }),
      description: () =>
        t("ingredients.merge.confirm_help", { source: ingredient.name, target: into.label }),
      returnFocus: button,
      content: ({ close }) => (
        <div className="mt-lg flex flex-wrap justify-end gap-xs">
          <Button variant="outline" className="min-h-11" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            className="min-h-11"
            onClick={() => {
              close();
              merge(into.value);
            }}
          >
            {t("ingredients.merge.confirm")}
          </Button>
        </div>
      ),
    });
  }

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="grid min-w-0 gap-sm border-t border-primary pt-md"
    >
      <h3 id={`${inputId}-title`} className="m-0 font-heading text-xl font-semibold">
        {t("ingredients.merge.title")}
      </h3>
      <p className="m-0 text-caption text-muted-foreground">
        {t("ingredients.merge.help", { name: ingredient.name })}
      </p>
      <div ref={setContainer} className="grid min-w-0 gap-xs">
        <Label htmlFor={inputId} className="text-label">
          {t("ingredients.merge.target")}
        </Label>
        <Combobox
          options={options}
          value={target}
          onValueChange={(option) => {
            setTarget(option);
            reset();
          }}
          loading={loading}
          error={catalogError ? errorMessage(catalogError) : undefined}
          disabled={disabled || merging}
        >
          <ComboboxInput id={inputId} className="text-body h-11 min-w-0 md:text-body" />
          <ComboboxContent
            container={container}
            aria-label={t("ingredients.merge.target")}
            className="max-h-[220px] overflow-y-auto"
            emptyText={t("meals.ingredient_manager.empty_options")}
            loadingText={t("meals.ingredient_manager.loading_options_list")}
            getStatusText={(count) => t("meals.ingredient_manager.options_available", { count })}
          />
        </Combobox>
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {errorMessage(error)}
          {blockedMeals.length > 0 &&
            ` ${t("ingredients.merge.blocked_meals", {
              meals: formatList(blockedMeals.map((meal) => meal.name)),
            })}`}
        </p>
      )}
      <Button
        variant="outline"
        className="min-h-11 justify-self-start"
        aria-haspopup="dialog"
        disabled={disabled || merging || !target}
        onClick={(event) => confirm(event.currentTarget)}
      >
        {merging ? t("ingredients.merge.merging") : t("ingredients.merge.start")}
      </Button>
    </section>
  );
}
