import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useIngredients } from "../meals/queries";
import { BuyingForm } from "./BuyingForm";
import { IngredientPreview } from "./IngredientPreview";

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
    <IngredientPreview
      ingredient={ingredient}
      ingredientId={ingredientId}
      recipes={ingredient.meals}
      focusMealId={focusMealId}
      emptyMessage={t("ingredients.form.unused_ingredient")}
      onEdit={onEdit}
      buying={<BuyingForm key={ingredient.id} ingredient={ingredient} />}
    />
  );
}
