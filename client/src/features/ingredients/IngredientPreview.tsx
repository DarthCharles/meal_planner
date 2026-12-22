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

import { formatLocale, useI18n } from "../../i18n";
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
  buying,
}: {
  ingredient?: Ingredient;
  ingredientId: string;
  recipes: PreviewRecipe[];
  focusMealId?: string;
  emptyMessage: string;
  catalogStatus?: ReactNode;
  onEdit: MouseEventHandler<HTMLButtonElement>;
  /** The buying form, shown as a second tab where the question is asked. */
  buying?: ReactNode;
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

  const recipeRegion = (
    <div
      role="region"
      aria-label={t("shopping_list.ingredient")}
      tabIndex={0}
      className={`flex-1 ${scrollRegion}`}
    >
      {recipeList}
    </div>
  );
  if (!ingredient) return recipeRegion;

  const category = t(`reference.shopping_categories.${ingredient.shopping_category}`);
  const count = new Intl.NumberFormat(formatLocale()).format(recipes.length);

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-sm">
        <p className="m-0 text-caption text-muted-foreground">{category}</p>
        {!ingredient.listed && (
          <Button type="button" variant="link" className="h-auto" onClick={onEdit}>
            {t("ingredients.form.edit_ingredient")}
          </Button>
        )}
      </div>
      {buying ? (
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
          <TabsContent value="buying" className="flex min-h-0 min-w-0 flex-col">
            {buying}
          </TabsContent>
        </Tabs>
      ) : (
        <div className="mt-sm flex min-h-0 flex-1 flex-col">{recipeRegion}</div>
      )}
    </>
  );
}
