import { useLayoutEffect, useRef, useState } from "react";

import { Button, Item, ItemSeparator } from "@darthcharles/greda";
import { ChevronRight, Plus } from "@darthcharles/greda/icons";
import { type UseFieldArrayReturn, useFormContext, useWatch } from "react-hook-form";

import type { UnitCatalog } from "@api/types";

import { useI18n } from "../../i18n";
import type { IngredientRowValues, MealFormValues } from "../../types";
import { type IngredientRowErrors, rowIngredient, rowName } from "./ingredientDraft";
import { IngredientSheet } from "./IngredientSheet";
import { formatRecipeAmount, validQuantity } from "./quantity";
import { useIngredients } from "./queries";

type RemovedIngredient = {
  index: number;
  row: IngredientRowValues;
  errors?: IngredientRowErrors;
};

const emptyIngredient: IngredientRowValues = { name: "", quantity: "", unit: "", note: "" };

export function IngredientManager({
  units,
  disabled,
  ingredientArray: { fields, append, insert, remove },
  rowErrors,
  onRowErrorsChange,
}: {
  units: UnitCatalog[];
  disabled: boolean;
  ingredientArray: UseFieldArrayReturn<MealFormValues, "ingredients">;
  rowErrors: Record<string, IngredientRowErrors>;
  onRowErrorsChange: (id: string, errors?: IngredientRowErrors) => void;
}) {
  const { t, locale } = useI18n();
  const { data: catalog, isPending: loading, error, refetch } = useIngredients();
  const { control, getValues, setValue } = useFormContext<MealFormValues>();
  useWatch({ control, name: "ingredients" });
  const rows = getValues("ingredients");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [removed, setRemoved] = useState<RemovedIngredient | null>(null);
  const pendingUndo = useRef<RemovedIngredient | null>(null);
  const rowButtons = useRef(new Map<number, HTMLButtonElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const returnIndex = useRef<number | null>(null);
  const adding = activeIndex === fields.length;
  const removalMessage = removed
    ? t("meals.ingredient_manager.removed_ingredient", {
        name: rowName(removed.row, catalog, locale),
      })
    : "";

  useLayoutEffect(() => {
    const restored = pendingUndo.current;
    if (!restored) return;
    pendingUndo.current = null;
    if (restored.errors) onRowErrorsChange(fields[restored.index].id, restored.errors);
    rowButtons.current.get(restored.index)?.focus();
  }, [fields, onRowErrorsChange]);

  function openRow(index: number) {
    returnIndex.current = index;
    setActiveIndex(index);
  }

  function restoreFocus() {
    const rowButton =
      returnIndex.current === null ? undefined : rowButtons.current.get(returnIndex.current);
    (rowButton ?? addButton.current)?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="meal-ingredients-label" className="grid min-w-0 gap-xs">
      <h3 id="meal-ingredients-label" className="m-0 text-subtitle">
        {t("common.ingredients")}
      </h3>
      {error && (
        <p role="alert" className="m-0 text-caption text-destructive">
          {t("meals.ingredient_manager.load_ingredients_error")}{" "}
          <Button type="button" variant="link" size="sm" onClick={() => void refetch()}>
            {t("meals.ingredient_manager.retry_ingredients")}
          </Button>
        </p>
      )}
      {fields.length > 0 && (
        <ul role="list" className="min-w-0">
          {fields.map(({ id }, index) => {
            const row = rows[index];
            const packageName = rowIngredient(row, catalog)?.buying.package_name;
            const name = rowName(row, catalog, locale);
            return (
              <li key={id} className="grid min-w-0">
                <Item asChild size="sm" inset="flush">
                  <button
                    ref={(button) => {
                      if (button) rowButtons.current.set(index, button);
                      else rowButtons.current.delete(index);
                    }}
                    type="button"
                    disabled={disabled}
                    aria-haspopup="dialog"
                    aria-label={t("meals.ingredient_manager.edit_ingredient", { name })}
                    aria-describedby={rowErrors[id] ? `${id}-amount ${id}-details` : `${id}-amount`}
                    onClick={() => openRow(index)}
                  >
                    <span className="grid w-full grid-cols-[minmax(0,5rem)_minmax(0,1fr)_auto] items-center gap-sm text-left">
                      <span
                        id={`${id}-amount`}
                        className="text-label text-right wrap-anywhere text-action tabular-nums"
                      >
                        {row.unit && validQuantity(row.quantity)
                          ? formatRecipeAmount(row.quantity, row.unit, packageName)
                          : null}
                      </span>
                      <span className="grid min-w-0 text-body wrap-anywhere">
                        <span>
                          {name}
                          {row.note && <span className="text-muted-foreground">, {row.note}</span>}
                        </span>
                        {rowErrors[id] && (
                          <span id={`${id}-details`} className="text-caption text-destructive">
                            {t("meals.ingredient_manager.check_ingredient")}
                          </span>
                        )}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </span>
                  </button>
                </Item>
                <ItemSeparator />
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" className="sr-only">
        {removalMessage}
      </p>
      {removed && (
        <div className="flex flex-wrap items-center gap-x-sm">
          <p aria-hidden="true" className="m-0 text-caption wrap-anywhere text-muted-foreground">
            {removalMessage}
          </p>
          <Button
            type="button"
            variant="link"
            disabled={disabled}
            onClick={() => {
              pendingUndo.current = removed;
              insert(removed.index, removed.row, { shouldFocus: false });
              setRemoved(null);
            }}
          >
            {t("meals.ingredient_manager.undo")}
          </Button>
        </div>
      )}
      <Button
        ref={addButton}
        type="button"
        variant="link"
        className="justify-self-start"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => openRow(fields.length)}
      >
        <Plus aria-hidden="true" />
        {t("meals.ingredient_manager.add_ingredient")}
      </Button>
      {activeIndex !== null && (
        <IngredientSheet
          initialRow={adding ? emptyIngredient : rows[activeIndex]}
          adding={adding}
          units={units}
          catalog={catalog}
          loading={loading}
          catalogError={
            error && !catalog ? t("meals.ingredient_manager.load_ingredients_error") : undefined
          }
          serverErrors={adding ? undefined : rowErrors[fields[activeIndex].id]}
          onDismiss={() => setActiveIndex(null)}
          onRestoreFocus={restoreFocus}
          onDone={(row) => {
            if (adding) {
              append(row, { shouldFocus: false });
              returnIndex.current = null;
            } else {
              const path = `ingredients.${activeIndex}` as const;
              const previous = rows[activeIndex];
              if (
                row.name !== previous.name ||
                row.ingredient_id !== previous.ingredient_id ||
                row.quantity !== previous.quantity ||
                row.unit !== previous.unit ||
                row.note !== previous.note
              ) {
                setValue(path, row, { shouldDirty: true });
                onRowErrorsChange(fields[activeIndex].id);
              }
            }
            setActiveIndex(null);
          }}
          onRemove={() => {
            setRemoved({
              index: activeIndex,
              row: rows[activeIndex],
              errors: rowErrors[fields[activeIndex].id],
            });
            returnIndex.current = Math.min(activeIndex, rows.length - 2);
            onRowErrorsChange(fields[activeIndex].id);
            remove(activeIndex);
            setActiveIndex(null);
          }}
        />
      )}
    </section>
  );
}
