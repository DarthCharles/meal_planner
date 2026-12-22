import type { MouseEventHandler } from "react";

import { Button } from "@darthcharles/greda";

import { formatLocale, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { IngredientPreview } from "../ingredients/IngredientPreview";
import { weekdays } from "../meals/preferredDays";
import { useIngredients } from "../meals/queries";
import { calendarDate } from "./menuDates";
import { useMenu } from "./queries";

export function IngredientMenuMeals({
  menuId,
  ingredientId,
  focusMealId,
  onEdit,
}: {
  menuId: string;
  ingredientId: string;
  focusMealId?: string;
  onEdit: MouseEventHandler<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const { data: menu, isPending, error, refetch, isFetching } = useMenu(menuId);
  const {
    data: ingredients,
    isPending: isCatalogPending,
    error: ingredientsError,
    refetch: retryIngredients,
    isFetching: isCheckingIngredient,
  } = useIngredients({ enabled: !!menu });
  if (isPending) return <p role="status">{t("shopping_list.loading")}</p>;
  if (error)
    return (
      <div>
        <p role="alert">{errorMessage(error)}</p>
        <Button disabled={isFetching} onClick={() => void refetch()}>
          {t("common.try_again")}
        </Button>
      </div>
    );
  if (!menu) return <p role="alert">{t("shopping_list.menu_missing")}</p>;
  if (isCatalogPending) return <p role="status">{t("shopping_list.loading")}</p>;
  const ingredient = ingredients?.find((item) => item.id === ingredientId);
  const ingredientRemoved = !!ingredients && !ingredient;
  const matches = menu.days
    .flatMap((day) => day.slots.map((slot) => slot.meal))
    .filter((meal) => meal.ingredients.some((row) => row.ingredient_id === ingredientId));
  const locale = formatLocale();
  const shortWeekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const recipes = [...new Map(matches.map((meal) => [meal.id, meal])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .map(({ id, name }) => {
      const days = menu.days.filter((day) => day.slots.some((slot) => slot.meal.id === id));
      return {
        id,
        name,
        days:
          days.length === weekdays.length
            ? t("shopping_list.every_day")
            : days.map((day) => shortWeekday.format(calendarDate(day.date))).join(", "),
      };
    });
  return (
    <IngredientPreview
      ingredient={ingredient}
      ingredientId={ingredientId}
      recipes={recipes}
      focusMealId={focusMealId}
      emptyMessage={t("shopping_list.unused_in_menu")}
      onEdit={onEdit}
      catalogStatus={
        (ingredientRemoved || ingredientsError) && (
          <div className="mt-xs grid justify-items-start gap-xs text-body">
            {ingredientRemoved && <p>{t("shopping_list.ingredient_removed")}</p>}
            {ingredientsError && (
              <>
                <p role="alert">{errorMessage(ingredientsError)}</p>
                <Button disabled={isCheckingIngredient} onClick={() => void retryIngredients()}>
                  {t("common.try_again")}
                </Button>
              </>
            )}
          </div>
        )
      }
    />
  );
}
