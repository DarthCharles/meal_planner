import { type MouseEventHandler, type ReactNode, useEffect, useRef } from "react";

import {
  Button,
  Item,
  ItemSeparator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@darthcharles/greda";
import { ChevronRight } from "@darthcharles/greda/icons";

import type { Ingredient, MealReference } from "@api/types";

import { formatLocale, unitLabel, useI18n } from "../../i18n";
import { formatAmount } from "../meals/quantity";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";

type PreviewRecipe = MealReference & { days?: string };

const scrollRegion =
  "-mx-2xs min-h-0 min-w-0 overflow-y-auto overscroll-contain px-2xs py-2xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

export function IngredientPreview({
  ingredient,
  ingredientId,
  recipes,
  focusMealId,
  emptyMessage,
  catalogStatus,
  onEdit,
}: {
  ingredient?: Ingredient;
  ingredientId: string;
  recipes: PreviewRecipe[];
  focusMealId?: string;
  emptyMessage: string;
  catalogStatus?: ReactNode;
  onEdit: MouseEventHandler<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const { preview } = useWorkspaceNavigation();
  const focusedRecipe = useRef<HTMLButtonElement>(null);
  const hasCatalogEntry = Boolean(ingredient);
  const canRestoreFocus = recipes.some(({ id }) => id === focusMealId);

  useEffect(() => {
    if (!canRestoreFocus) return;
    const frame = requestAnimationFrame(() => focusedRecipe.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [canRestoreFocus, focusMealId, hasCatalogEntry]);

  const recipeList = (
    <>
      {recipes.length ? (
        <ul role="list">
          {recipes.map(({ id, name, days }, index) => (
            <li key={id}>
              {index > 0 && <ItemSeparator />}
              <Item asChild size="sm" inset="flush" className="w-full">
                <button
                  ref={id === focusMealId ? focusedRecipe : undefined}
                  type="button"
                  aria-label={name}
                  aria-description={days}
                  onClick={() => preview({ ingredient: ingredientId, meal: id, name })}
                >
                  <span className="min-w-0 flex-1 text-left text-body wrap-anywhere">
                    <span className="block">{name}</span>
                    {days && (
                      <span className="block text-caption text-muted-foreground">{days}</span>
                    )}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </button>
              </Item>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body">{emptyMessage}</p>
      )}
      {catalogStatus}
    </>
  );

  if (!ingredient) {
    return (
      <div
        role="region"
        aria-label={t("shopping_list.ingredient")}
        tabIndex={0}
        className={scrollRegion}
      >
        {recipeList}
      </div>
    );
  }

  const category = t(`reference.shopping_categories.${ingredient.shopping_category}`);
  const buyBy = t(`reference.buy_by.${ingredient.buy_by}`);
  const locale = formatLocale();
  const count = new Intl.NumberFormat(locale).format(recipes.length);
  const packageName = ingredient.package_name && unitLabel("package", 1, ingredient.package_name);

  return (
    <>
      <p className="shrink-0 text-caption text-muted-foreground">
        {category}
        {" · "}
        {buyBy}
      </p>
      <Tabs
        stableHeight
        defaultValue="recipes"
        className="mt-sm min-h-0 min-w-0 flex-1 grid-rows-[auto_minmax(0,1fr)]"
      >
        <TabsList
          aria-label={t("shopping_list.ingredient")}
          className="grid grid-cols-2 justify-self-stretch"
        >
          <TabsTrigger value="recipes" className="group">
            <span>
              {t("ingredients.preview.recipes")}{" "}
              <span className="text-action group-aria-selected:text-inherit">{count}</span>
            </span>
          </TabsTrigger>
          <TabsTrigger value="buying">{t("ingredients.preview.buying")}</TabsTrigger>
        </TabsList>
        <TabsContent value="recipes" className={scrollRegion}>
          {recipeList}
        </TabsContent>
        <TabsContent value="buying" className={scrollRegion}>
          <dl className="grid gap-sm wrap-anywhere">
            <div>
              <dt className="text-label text-muted-foreground">
                {t("ingredients.form.shopping_category")}
              </dt>
              <dd className="text-body">{category}</dd>
            </div>
            <div>
              <dt className="text-label text-muted-foreground">
                {t("ingredients.preview.buy_by")}
              </dt>
              <dd className="text-body">{buyBy}</dd>
            </div>
            {ingredient.buy_by === "package" && packageName && (
              <div>
                <dt className="text-label text-muted-foreground">
                  {t("ingredients.buying.package_name")}
                </dt>
                <dd className="text-body">
                  {packageName.charAt(0).toLocaleUpperCase(locale) + packageName.slice(1)}
                  {ingredient.package_size && ingredient.package_size_unit && (
                    <>
                      {" · "}
                      {formatAmount(ingredient.package_size, ingredient.package_size_unit)}
                    </>
                  )}
                </dd>
              </div>
            )}
          </dl>
          {ingredient.omit_from_shopping_list && (
            <p className="mt-sm text-body">{t("ingredients.preview.omitted")}</p>
          )}
        </TabsContent>
      </Tabs>
      <footer className="mt-sm flex shrink-0 justify-end border-t border-secondary pt-sm">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="grow desktop:grow-0"
          onClick={onEdit}
        >
          {t("ingredients.form.edit_ingredient")}
        </Button>
      </footer>
    </>
  );
}
