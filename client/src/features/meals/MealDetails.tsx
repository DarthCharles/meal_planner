import type { ReactNode } from "react";

import { Badge, Skeleton } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { SkeletonText } from "../../components/SkeletonText";
import { formatLocale, unitLabel, useI18n } from "../../i18n";
import { ingredientName } from "../../ingredientNames";
import { mealTypeColorClassName, mealTypeLabel } from "./mealTypes";
import { preferredDaysLabel } from "./preferredDays";
import { formatRecipeQuantity, parseQuantity } from "./quantity";

export function MealDetails({ meal }: { meal: Meal }) {
  const { t, locale } = useI18n();
  return (
    <MealDetailsLayout>
      <MealSummary servings={meal.servings} count={meal.ingredients.length} />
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
          <MealIngredientGrid>
            {meal.ingredients.map((row) => {
              const { id, note, quantity, unit, package_name } = row;
              const amount = parseQuantity(quantity);
              const count = amount > 0 && amount <= 1 ? 1 : amount;
              return (
                <MealIngredientTile
                  key={id}
                  quantity={
                    <>
                      <span className="text-subtitle font-normal text-action">
                        {formatRecipeQuantity(quantity, unit)}
                      </span>{" "}
                      <span className="text-label font-semibold text-secondary">
                        {unitLabel(unit, count, package_name)}
                      </span>
                    </>
                  }
                >
                  <p className="text-body leading-tight font-semibold">
                    {ingredientName(row, locale)}
                  </p>
                  {note && <p className="text-caption text-muted-foreground">{note}</p>}
                </MealIngredientTile>
              );
            })}
          </MealIngredientGrid>
        ) : (
          <p className="text-body text-muted-foreground">
            {t("meals.details.no_meal_ingredients")}
          </p>
        )}
      </section>
      <MealPlanStrip>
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
      </MealPlanStrip>
      {meal.instructions && (
        <p className="max-w-prose text-body whitespace-pre-line text-secondary">
          {meal.instructions}
        </p>
      )}
    </MealDetailsLayout>
  );
}

function MealDetailsLayout({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-md wrap-anywhere">{children}</div>;
}

function MealSummary({
  servings,
  count,
  pending = false,
}: {
  servings: number;
  count: number;
  pending?: boolean;
}) {
  const { t } = useI18n();
  const summary = (
    <p className={`text-label text-muted-foreground ${pending ? "invisible" : ""}`}>
      <span className="text-subtitle font-normal text-action">
        {new Intl.NumberFormat(formatLocale()).format(servings)}
      </span>{" "}
      {t("meals.details.servings_label", { count: servings })}
      {" · "}
      {t("meals.details.ingredient_count", { count })}
    </p>
  );
  return pending ? (
    <div className="relative">
      {summary}
      <Skeleton className="absolute inset-y-1/4 start-0 w-1/3" />
    </div>
  ) : (
    summary
  );
}

function MealIngredientGrid({
  children,
  pending = false,
}: {
  children: ReactNode;
  pending?: boolean;
}) {
  return (
    <ul
      className="grid grid-cols-2 gap-xs @lg:grid-cols-3"
      role="list"
      data-testid={pending ? "recipe-loading-tiles" : undefined}
    >
      {children}
    </ul>
  );
}

function MealIngredientTile({ quantity, children }: { quantity: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-h-21 min-w-0 flex-col justify-start gap-2xs rounded-md surface-raised px-sm py-xs shadow-sm">
      <div className="flex flex-wrap items-baseline gap-x-2xs">{quantity}</div>
      <div>{children}</div>
    </li>
  );
}

function MealPlanStrip({ children, pending = false }: { children: ReactNode; pending?: boolean }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-xs rounded-md px-md py-sm
        ${pending ? "surface-raised" : "surface-secondary"}`}
    >
      {children}
    </div>
  );
}

export function MealDetailsSkeleton() {
  const { t } = useI18n();
  const tileCount = 3;
  return (
    <>
      <span className="sr-only" role="status">
        {t("meals.details.loading_meal")}
      </span>
      <div aria-hidden="true">
        <MealDetailsLayout>
          <MealSummary servings={1} count={tileCount} pending />
          <MealIngredientGrid pending>
            {Array.from({ length: tileCount }, (_, tile) => (
              <MealIngredientTile
                key={tile}
                quantity={<SkeletonText className="w-xl text-subtitle" />}
              >
                <SkeletonText className="w-3/4 text-body leading-tight" />
              </MealIngredientTile>
            ))}
          </MealIngredientGrid>
          <MealPlanStrip pending>
            <div className="relative">
              <Badge variant="secondary" className="invisible">
                {mealTypeLabel("lunch")}
              </Badge>
              <Skeleton className="absolute inset-0" />
            </div>
            <SkeletonText className="w-2xl text-label" />
          </MealPlanStrip>
          <SkeletonText className="w-2/3 max-w-prose text-body" />
        </MealDetailsLayout>
      </div>
    </>
  );
}
