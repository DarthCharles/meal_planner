import { type MouseEvent, useState } from "react";

import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@darthcharles/greda";
import { ChevronRight, Plus } from "@darthcharles/greda/icons";

import type { Ingredient } from "@api/types";

import { CollectionEmpty } from "../../components/CollectionEmpty";
import { CollectionError } from "../../components/CollectionError";
import { CollectionGroup, CollectionGroups } from "../../components/CollectionGroup";
import { CollectionHeader } from "../../components/CollectionHeader";
import { CollectionRow } from "../../components/CollectionRow";
import { CollectionRowsSkeleton } from "../../components/CollectionRowsSkeleton";
import { CollectionScreen } from "../../components/CollectionScreen";
import { SkeletonButton } from "../../components/SkeletonButton";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { ingredientName, sortByName } from "../../ingredientNames";
import { findIngredientByName, searchIngredients } from "../../ingredientSearch";
import { useIngredients } from "../meals/queries";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { buyingSummary, inKitchen } from "./buying";
import { useShoppingCategories } from "./queries";

/** Foods beyond the household's own that a search shows before asking for more letters. */
const moreLimit = 20;

export function IngredientsScreen() {
  const { t, locale } = useI18n();
  const { openEditor, previewLink } = useWorkspaceNavigation();
  const {
    data: ingredients,
    isPending: loadingIngredients,
    error: ingredientsError,
    refetch: refetchIngredients,
    isFetching: fetchingIngredients,
  } = useIngredients();
  const {
    data: categoryCatalog,
    isPending: loadingCategories,
    error: categoriesError,
    refetch: refetchCategories,
    isFetching: fetchingCategories,
  } = useShoppingCategories();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [unused, setUnused] = useState(false);
  const text = search.trim();
  const loading = loadingIngredients || loadingCategories;
  const error = ingredientsError ?? categoriesError;
  const pending = loading && !error;
  const ready = !!ingredients && !!categoryCatalog;
  const kitchen = ingredients?.filter(inKitchen) ?? [];
  const unusedIngredients = kitchen.filter((ingredient) => ingredient.meals.length === 0);
  const unusedCount = unusedIngredients.length;
  const shown = unused ? unusedIngredients : kitchen;
  const inCategory = (ingredient: Ingredient) =>
    category === "all" || ingredient.shopping_category === category;
  const filtered = sortByName(shown.filter(inCategory), locale);
  const categories = [...(categoryCatalog ?? [])].sort((left, right) => {
    const leftPosition = left.code === "uncategorized" ? -1 : left.position;
    const rightPosition = right.code === "uncategorized" ? -1 : right.position;
    return leftPosition - rightPosition;
  });
  const groups = categories
    .map(({ code }) => ({
      code,
      items: filtered.filter((item) => item.shopping_category === code),
    }))
    .filter(({ items }) => items.length);
  const matches = searchIngredients(ingredients ?? [], text, locale).filter(({ ingredient }) =>
    inCategory(ingredient),
  );
  const shownIds = new Set(shown.map(({ id }) => id));
  const ownMatches = matches.filter(({ ingredient }) => shownIds.has(ingredient.id));
  const moreMatches = unused ? [] : matches.filter(({ ingredient }) => !inKitchen(ingredient));
  const canAddOwn = !unused && !!text && !findIngredientByName(ingredients ?? [], text);
  const uncategorized = groups.find(({ code }) => code === "uncategorized")?.items.length ?? 0;
  const activeCategory = categories.find(({ code }) => code === category);
  const filterDescription = activeCategory
    ? t(`reference.shopping_categories.${activeCategory.code}`)
    : undefined;
  const count = t("ingredients.screen.in_kitchen_count", { count: filtered.length });
  const addIngredient = ({ currentTarget }: MouseEvent<HTMLButtonElement>) =>
    openEditor("/ingredients/new", currentTarget);
  const clearFilters = () => {
    setSearch("");
    setCategory("all");
  };

  /** One ingredient, with how it is bought and its recipes when the household has them. */
  const row = (ingredient: Ingredient, explanation?: string) => {
    const name = ingredientName(ingredient, locale);
    const summary = buyingSummary(ingredient.buying, t);
    return (
      <CollectionRow
        key={ingredient.id}
        name={name}
        description={explanation}
        link={previewLink({ ingredient: ingredient.id, name })}
        marker={
          <span className="flex items-center gap-xs text-muted-foreground">
            {/* Apart enough to read as two facts, on one line or two. */}
            <span className="flex flex-wrap justify-end gap-x-md text-right text-caption">
              {summary && <span>{summary}</span>}
              {ingredient.meals.length > 0 && (
                <span>
                  {t("ingredients.screen.recipe_count", { count: ingredient.meals.length })}
                </span>
              )}
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </span>
        }
        action={
          ingredient.shopping_category === "uncategorized" &&
          !ingredient.listed && (
            <Button
              type="button"
              variant="link"
              className="h-auto max-w-[40%] whitespace-normal"
              aria-label={t("ingredients.screen.choose_ingredient_category", { name })}
              onClick={({ currentTarget }) =>
                openEditor(`/ingredients/${ingredient.id}/edit?section=category`, currentTarget)
              }
            >
              {t("ingredients.screen.choose_category")}
            </Button>
          )
        }
      />
    );
  };
  /** A group of matches, counting all of them even when it shows only some. */
  const results = (title: string, found: typeof matches, limit?: number) => (
    <CollectionGroup title={title} count={found.length}>
      {found
        .slice(0, limit)
        .map(({ ingredient, via }) =>
          row(
            ingredient,
            via &&
              t(
                via.kind === "synonym"
                  ? "ingredients.search.also_called"
                  : "ingredients.search.other_language",
                { name: via.text },
              ),
          ),
        )}
    </CollectionGroup>
  );

  return (
    <CollectionScreen
      titleId="ingredients-title"
      header={
        <CollectionHeader
          titleId="ingredients-title"
          title={t(unused ? "ingredients.screen.unused" : "ingredients.screen.title")}
          pending={pending}
          count={
            ready && (
              <>
                {filterDescription
                  ? t("collection.filtered_count", { count, filters: filterDescription })
                  : count}
                {category !== "uncategorized" &&
                  !!uncategorized &&
                  ` · ${t("ingredients.screen.uncategorized_count", { count: uncategorized })}`}
              </>
            )
          }
          actionLabel={t("ingredients.screen.add_ingredient")}
          onAdd={addIngredient}
        />
      }
      search={
        pending || (ready && !!ingredients.length)
          ? {
              label: t("ingredients.screen.search_ingredients"),
              placeholder: t("ingredients.screen.search_any"),
              value: search,
              onChange: setSearch,
              filters: (
                <Select value={category} onValueChange={setCategory} disabled={!categoryCatalog}>
                  <SelectTrigger
                    aria-label={t("ingredients.screen.category")}
                    className="h-auto w-fit max-w-full min-w-0 [&>span]:line-clamp-none [&>span]:whitespace-normal [&>svg]:shrink-0"
                  >
                    <span className="me-xs shrink-0 text-caption text-muted-foreground">
                      {t("ingredients.screen.category")}
                    </span>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("collection.all")}</SelectItem>
                    {categories.map(({ code }) => (
                      <SelectItem key={code} value={code}>
                        {t(`reference.shopping_categories.${code}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            }
          : undefined
      }
    >
      {(unused || unusedCount > 0 || (pending && !ingredients)) && (
        <div className="flex justify-end">
          {unused || unusedCount > 0 ? (
            <Button type="button" variant="link" onClick={() => setUnused(!unused)}>
              {unused
                ? t("ingredients.screen.back_to_ingredients")
                : t("ingredients.screen.unused_count", { count: unusedCount })}
            </Button>
          ) : (
            <SkeletonButton variant="link">
              {t("ingredients.screen.unused_count", { count: 1 })}
            </SkeletonButton>
          )}
        </div>
      )}
      {error && (
        <CollectionError
          message={`${t("ingredients.screen.load_error")} ${errorMessage(error)}`}
          retryLabel={t("ingredients.screen.retry")}
          retrying={fetchingIngredients || fetchingCategories}
          onRetry={() => {
            if (ingredientsError) void refetchIngredients();
            if (categoriesError) void refetchCategories();
          }}
        />
      )}
      {pending && (
        <div role="status" aria-label={t("ingredients.screen.loading_ingredients_label")}>
          <CollectionGroups>
            {[1, 2, 2].map((count, index) => (
              <CollectionGroup key={index} count={count} pending>
                <CollectionRowsSkeleton count={count} />
              </CollectionGroup>
            ))}
          </CollectionGroups>
        </div>
      )}
      {ready && !text && !shown.length && (
        <CollectionEmpty
          title={t(
            unused
              ? "ingredients.screen.no_unused_ingredients"
              : "ingredients.screen.no_ingredients",
          )}
          description={unused ? undefined : t("ingredients.screen.first_ingredient")}
          action={
            unused
              ? undefined
              : { label: t("ingredients.screen.add_ingredient"), run: addIngredient }
          }
        />
      )}
      {ready && !text && !!shown.length && !groups.length && (
        <CollectionEmpty
          title={t("ingredients.screen.no_ingredients_found")}
          description={t("collection.current_filters", { filters: filterDescription! })}
          action={{ label: t("collection.clear_filters"), run: clearFilters }}
        />
      )}
      {ready && !text && !!groups.length && (
        <CollectionGroups label={t("ingredients.screen.ingredient_catalog")}>
          {groups.map(({ code, items }) => (
            <CollectionGroup
              key={code}
              title={t(`reference.shopping_categories.${code}`)}
              count={items.length}
            >
              {items.map((ingredient) => row(ingredient))}
            </CollectionGroup>
          ))}
        </CollectionGroups>
      )}
      {ready && !!text && !ownMatches.length && !moreMatches.length && (
        <CollectionEmpty
          title={t("collection.no_search_results", { search: text })}
          description={
            filterDescription
              ? t("collection.current_filters", { filters: filterDescription })
              : undefined
          }
          action={{ label: t("collection.clear_filters"), run: clearFilters }}
        />
      )}
      {ready && !!text && (!!ownMatches.length || !!moreMatches.length) && (
        <CollectionGroups label={t("ingredients.screen.ingredient_catalog")}>
          {!!ownMatches.length && results(t("ingredients.screen.in_kitchen"), ownMatches)}
          {!!moreMatches.length &&
            results(t("ingredients.screen.more_foods"), moreMatches, moreLimit)}
        </CollectionGroups>
      )}
      {ready && !!text && moreMatches.length > moreLimit && (
        <p className="my-sm text-caption text-muted-foreground">
          {t("ingredients.screen.keep_typing")}
        </p>
      )}
      {ready && canAddOwn && (
        <Button
          type="button"
          variant="link"
          className="mt-sm h-auto max-w-full justify-start text-left whitespace-normal wrap-anywhere"
          onClick={({ currentTarget }) =>
            openEditor(`/ingredients/new?${new URLSearchParams({ name: text })}`, currentTarget)
          }
        >
          <Plus aria-hidden="true" className="mr-xs size-4 shrink-0" />
          {t("ingredients.search.add_own", { name: text })}
        </Button>
      )}
    </CollectionScreen>
  );
}
