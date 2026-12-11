import { type MouseEventHandler, useEffect, useRef } from "react";

import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useIngredients } from "../meals/queries";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";

export function IngredientUsage({
  ingredientId,
  focusMealId,
  onEdit,
}: {
  ingredientId: string;
  focusMealId?: string;
  onEdit: MouseEventHandler<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const { data: ingredients, isPending, error, refetch, isFetching } = useIngredients();
  const { preview } = useWorkspaceNavigation();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (focusMealId)
      list.current
        ?.querySelector<HTMLButtonElement>(`[data-meal-id="${focusMealId}"]`)
        ?.focus({ preventScroll: true });
  }, [focusMealId, ingredients]);
  if (isPending) return <p role="status">{t("editor.loading")}</p>;
  if (error && !ingredients)
    return (
      <div className="space-y-sm">
        <p role="alert">{errorMessage(error)}</p>
        <Button disabled={isFetching} onClick={() => void refetch()}>
          {t("common.try_again")}
        </Button>
      </div>
    );
  const ingredient = ingredients?.find((entry) => entry.id === ingredientId);
  if (!ingredient) return <p role="alert">{t("editor.missing")}</p>;
  return (
    <div className="grid min-w-0 gap-lg wrap-anywhere">
      <p className="m-0 text-body text-muted-foreground">{t("ingredients.form.meals_using")}</p>
      {ingredient.meals.length ? (
        <ul ref={list} className="m-0 grid list-none gap-xs p-0">
          {ingredient.meals.map((meal) => (
            <li key={meal.id}>
              <Button
                data-meal-id={meal.id}
                variant="link"
                className="h-auto min-h-11 max-w-full whitespace-normal px-0 text-left text-body"
                onClick={() =>
                  preview({ ingredient: ingredientId, meal: meal.id, name: meal.name })
                }
              >
                {meal.name}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-body">{t("ingredients.form.unused_ingredient")}</p>
      )}
      <div className="border-t border-primary pt-md">
        <Button variant="link" className="min-h-11 px-0" onClick={onEdit}>
          {t("ingredients.form.edit_ingredient")}
        </Button>
      </div>
    </div>
  );
}
