import type { CSSProperties, ReactNode } from "react";

import { Button, Card, Checkbox, Skeleton } from "@darthcharles/greda";

import type { CookbookRecipe, MealTypeCode } from "@api/types";

import { useDialog } from "../../components/dialog/useDialog";
import { getLocale, useI18n } from "../../i18n";
import { mealTypeLabel } from "../../i18n/labels";
import { formatRecipeAmount } from "../meals/quantity";

export function CookbookRecipes({
  recipes,
  mealTime,
  selected,
  onToggle,
  busy,
}: {
  recipes: CookbookRecipe[];
  mealTime: MealTypeCode;
  selected: ReadonlySet<string>;
  onToggle: (code: string) => void;
  busy: boolean;
}) {
  const { locale, t } = useI18n();
  const { openDialog } = useDialog();

  return (
    <RecipeList size={recipes.length} label={mealTypeLabel(mealTime)}>
      {recipes.map((recipe, index) => {
        const added = recipe.meal_id !== null;
        const name = recipe[`name_${locale}`];
        return (
          <RecipeRow key={recipe.code} index={index} size={recipes.length}>
            {added ? (
              <div className="flex min-h-14 min-w-0 flex-1 items-center gap-sm pl-md">
                <span className="size-md shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-body font-semibold wrap-anywhere">{name}</span>
                <span className="shrink-0 text-caption text-muted">
                  {t("cookbook.added_recipe")}
                </span>
              </div>
            ) : (
              <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-sm py-xs pl-md hover:bg-muted has-[:disabled]:cursor-default">
                <Checkbox
                  className="scroll-mb-32"
                  checked={selected.has(recipe.code)}
                  disabled={busy}
                  onCheckedChange={() => onToggle(recipe.code)}
                />
                <span className="min-w-0 text-body font-semibold wrap-anywhere">{name}</span>
              </label>
            )}
            <Button
              size="lg"
              variant="link"
              className="scroll-mb-32"
              aria-label={t("cookbook.preview", { name })}
              aria-haspopup="dialog"
              disabled={busy}
              onClick={({ currentTarget }) =>
                openDialog({
                  title: () => recipe[`name_${getLocale()}`],
                  returnFocus: currentTarget,
                  content: () => <RecipePreview recipe={recipe} />,
                })
              }
            >
              {t("cookbook.view_recipe")}
            </Button>
          </RecipeRow>
        );
      })}
    </RecipeList>
  );
}

export function CookbookRecipeSkeleton() {
  const { t } = useI18n();
  const size = 6;
  return (
    <div role="status" aria-label={t("cookbook.loading")}>
      <RecipeList size={size}>
        {Array.from({ length: size }, (_, index) => (
          <RecipeRow key={index} index={index} size={size}>
            <div aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-sm px-md">
              <Skeleton className="size-md shrink-0" />
              <Skeleton className="h-sm w-36 max-w-full" />
            </div>
            <Skeleton aria-hidden="true" className="mr-lg h-xs w-lg shrink-0" />
          </RecipeRow>
        ))}
      </RecipeList>
    </div>
  );
}

function RecipeList({
  size,
  label,
  children,
}: {
  size: number;
  label?: string;
  children: ReactNode;
}) {
  const rows = Math.max(1, Math.ceil(size / 2));
  return (
    <Card>
      <ul
        role="list"
        aria-label={label}
        aria-hidden={!label || undefined}
        style={{ "--cookbook-rows": rows } as CSSProperties}
        className={`relative m-0 grid list-none p-0 wide:grid-flow-col wide:grid-rows-[repeat(var(--cookbook-rows),minmax(0,auto))] ${size > 1 ? "wide:grid-cols-2 wide:before:pointer-events-none wide:before:absolute wide:before:inset-y-0 wide:before:left-1/2 wide:before:border-l wide:before:border-secondary" : ""}`}
      >
        {children}
      </ul>
    </Card>
  );
}

function RecipeRow({
  index,
  size,
  children,
}: {
  index: number;
  size: number;
  children: ReactNode;
}) {
  const firstInRightColumn = index === Math.ceil(size / 2);
  return (
    <li
      className={`flex min-h-14 min-w-0 scroll-mb-32 items-center border-secondary ${index > 0 ? "border-t" : ""} ${firstInRightColumn ? "wide:border-t-0" : ""}`}
    >
      {children}
    </li>
  );
}

function RecipePreview({ recipe }: { recipe: CookbookRecipe }) {
  const { locale, t } = useI18n();
  return (
    <div className="space-y-md">
      <section aria-labelledby="cookbook-preview-ingredients">
        <h3 id="cookbook-preview-ingredients" className="m-0 text-subtitle">
          {t("cookbook.ingredients")}
        </h3>
        <p className="mt-2xs mb-xs text-caption text-muted">
          {t("cookbook.servings", { count: recipe.servings })}
        </p>
        <ul className="m-0 list-none p-0">
          {recipe.ingredients.map((ingredient, index) => {
            const note = ingredient[`note_${locale}`];
            return (
              <li
                key={`${ingredient.ingredient_id}:${index}`}
                className="border-t border-secondary py-xs text-body first:border-t-0"
              >
                <p className="m-0">
                  {ingredient[`name_${locale}`]}
                  <span className="ml-xs text-muted">
                    {formatRecipeAmount(ingredient.quantity, ingredient.unit)}
                  </span>
                </p>
                {note && <p className="m-0 text-caption text-muted">{note}</p>}
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="cookbook-preview-instructions">
        <h3 id="cookbook-preview-instructions" className="m-0 text-subtitle">
          {t("cookbook.instructions")}
        </h3>
        <p className="mt-xs mb-0 text-body whitespace-pre-wrap">
          {recipe[`instructions_${locale}`]}
        </p>
      </section>
    </div>
  );
}
