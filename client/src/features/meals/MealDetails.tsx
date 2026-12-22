import { Badge, Skeleton } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { formatLocale, unitLabel, useI18n } from "../../i18n";
import { mealTypeColorClassName, mealTypeLabel } from "./mealTypes";
import { preferredDaysLabel } from "./preferredDays";
import { formatRecipeQuantity, parseQuantity } from "./quantity";

const ingredientGrid = "grid grid-cols-2 gap-xs @lg:grid-cols-3";
const ingredientTile = "min-h-21 min-w-0 rounded-md surface-raised px-sm py-xs shadow-sm";

export function MealDetails({ meal }: { meal: Meal }) {
  const { t } = useI18n();
  return (
    <div className="grid min-w-0 gap-md wrap-anywhere">
      <p className="text-label text-muted-foreground">
        <span className="text-subtitle font-normal text-action">
          {new Intl.NumberFormat(formatLocale()).format(meal.servings)}
        </span>{" "}
        {t("meals.details.servings_label", { count: meal.servings })}
        {" · "}
        {t("meals.details.ingredient_count", { count: meal.ingredients.length })}
      </p>
      {meal.archived_at && (
        <div>
          <p className="text-label">{t("meals.details.archived")}</p>
          <p className="text-caption text-muted-foreground">
            {t("meals.details.archived_caption")}
          </p>
        </div>
      )}
      <section aria-label={t("common.ingredients")}>
        {meal.ingredients.length ? (
          <ul className={ingredientGrid} role="list">
            {meal.ingredients.map(({ id, name, note, quantity, unit, package_name }) => {
              const amount = parseQuantity(quantity);
              const count = amount > 0 && amount <= 1 ? 1 : amount;
              return (
                <li key={id} className={`${ingredientTile} flex flex-col justify-start gap-2xs`}>
                  <p className="flex flex-wrap items-baseline gap-x-2xs">
                    <span className="text-subtitle font-normal text-action">
                      {formatRecipeQuantity(quantity, unit)}
                    </span>{" "}
                    <span className="text-label font-semibold text-secondary">
                      {unitLabel(unit, count, package_name)}
                    </span>
                  </p>
                  <div>
                    <p className="text-body leading-tight font-semibold">{name}</p>
                    {note && <p className="text-caption text-muted-foreground">{note}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-body text-muted-foreground">
            {t("meals.details.no_meal_ingredients")}
          </p>
        )}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-xs rounded-md surface-secondary px-md py-sm">
        <ul
          className="flex flex-wrap gap-2xs"
          role="list"
          aria-label={t("meals.details.meal_times")}
        >
          {meal.meal_types.map((type) => (
            <li key={type}>
              <Badge
                variant="secondary"
                className={`whitespace-normal ${mealTypeColorClassName(type)}`}
              >
                {mealTypeLabel(type)}
              </Badge>
            </li>
          ))}
        </ul>
        <p className="text-label text-muted-foreground">
          <span className="sr-only">{t("meals.details.preferred_days_prefix")}</span>
          <span>{preferredDaysLabel(meal.preferred_days)}</span>
        </p>
      </div>
      {meal.instructions && (
        <p className="max-w-prose text-body whitespace-pre-line text-secondary">
          {meal.instructions}
        </p>
      )}
    </div>
  );
}

export function MealDetailsSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status">
      <span className="sr-only">{t("meals.details.loading_meal")}</span>
      <div className="grid gap-md" aria-hidden="true">
        <Skeleton className="h-4 w-36" />
        <div className={ingredientGrid} data-testid="recipe-loading-tiles">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={`${ingredientTile} flex flex-col justify-start gap-2xs`}>
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
