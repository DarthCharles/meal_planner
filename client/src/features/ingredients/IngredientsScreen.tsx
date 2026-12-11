import { type MouseEvent, useState } from "react";

import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Toggle,
} from "@darthcharles/greda";

import { CollectionEmpty } from "../../components/CollectionEmpty";
import { CollectionError } from "../../components/CollectionError";
import { CollectionGroup } from "../../components/CollectionGroup";
import { CollectionHeader } from "../../components/CollectionHeader";
import { CollectionRow } from "../../components/CollectionRow";
import { CollectionRowsSkeleton } from "../../components/CollectionRowsSkeleton";
import { searchableName } from "../../components/collectionSearch";
import { CollectionToolbar } from "../../components/CollectionToolbar";
import { formatList, useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useIngredients } from "../meals/queries";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { useShoppingCategories } from "./queries";

export function IngredientsScreen() {
  const { t } = useI18n();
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
  const [omitted, setOmitted] = useState(false);
  const query = searchableName(search.trim());
  const loading = loadingIngredients || loadingCategories;
  const error = ingredientsError ?? categoriesError;
  const ready = !!ingredients && !!categoryCatalog;
  const filtered = (ingredients ?? []).filter(
    (ingredient) =>
      (category === "all" || ingredient.shopping_category === category) &&
      (!unused || ingredient.meals.length === 0) &&
      (!omitted || ingredient.omit_from_shopping_list) &&
      searchableName(ingredient.name).includes(query),
  );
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
  const uncategorized = groups.find(({ code }) => code === "uncategorized")?.items.length ?? 0;
  const omittedCount =
    ingredients?.filter((ingredient) => ingredient.omit_from_shopping_list).length ?? 0;
  const activeCategory = categories.find(({ code }) => code === category);
  const filterLabels = [
    ...(activeCategory ? [t(`reference.shopping_categories.${activeCategory.code}`)] : []),
    ...(unused ? [t("ingredients.screen.unused")] : []),
    ...(omitted ? [t("ingredients.screen.not_on_list")] : []),
  ];
  const filterDescription = formatList(filterLabels);
  const count = t("ingredients.screen.ingredient_count", { count: filtered.length });
  const addIngredient = ({ currentTarget }: MouseEvent<HTMLButtonElement>) =>
    openEditor("/ingredients/new", currentTarget);
  const clearFilters = () => {
    setSearch("");
    setCategory("all");
    setUnused(false);
    setOmitted(false);
  };

  return (
    <section aria-labelledby="ingredients-title" className="min-w-0 pb-xl">
      <CollectionToolbar
        header={
          <CollectionHeader
            titleId="ingredients-title"
            title={t("ingredients.screen.title")}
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
          ready && !!ingredients?.length
            ? {
                label: t("ingredients.screen.search_ingredients"),
                placeholder: t("collection.search_count", {
                  entries: t("ingredients.screen.ingredient_count", {
                    count: ingredients.length,
                  }),
                }),
                value: search,
                onChange: setSearch,
                filters: (
                  <div className="flex flex-wrap items-center gap-x-xs gap-y-md">
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger
                        aria-label={t("ingredients.screen.category")}
                        className="h-auto min-h-11 w-fit max-w-full min-w-0 gap-xs [&>span]:line-clamp-none [&>span]:whitespace-normal [&>svg]:shrink-0"
                      >
                        <span className="shrink-0 text-caption text-muted-foreground">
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
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={unused}
                      onPressedChange={setUnused}
                    >
                      {t("ingredients.screen.unused")}
                    </Toggle>
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={omitted}
                      onPressedChange={setOmitted}
                    >
                      {t("ingredients.screen.not_on_list_count", { count: omittedCount })}
                    </Toggle>
                  </div>
                ),
              }
            : undefined
        }
      />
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
      {loading && !error && (
        <CollectionRowsSkeleton label={t("ingredients.screen.loading_ingredients_label")} />
      )}
      {ready && !ingredients?.length && (
        <CollectionEmpty
          title={t("ingredients.screen.no_ingredients")}
          description={t("ingredients.screen.first_ingredient")}
          action={{ label: t("ingredients.screen.add_ingredient"), run: addIngredient }}
        />
      )}
      {ready && !!ingredients?.length && !groups.length && (
        <CollectionEmpty
          title={
            search.trim()
              ? t("collection.no_search_results", { search: search.trim() })
              : t("ingredients.screen.no_ingredients_found")
          }
          description={
            filterDescription
              ? t("collection.current_filters", { filters: filterDescription })
              : undefined
          }
          action={{ label: t("collection.clear_filters"), run: clearFilters }}
        />
      )}
      {ready && !!groups.length && (
        <div
          role="region"
          aria-label={t("ingredients.screen.ingredient_catalog")}
          className="grid gap-sm wide:gap-md"
        >
          {groups.map(({ code, items }) => (
            <CollectionGroup
              key={code}
              title={t(`reference.shopping_categories.${code}`)}
              count={items.length}
            >
              {items.map((ingredient) => (
                <CollectionRow
                  key={ingredient.id}
                  name={ingredient.name}
                  description={
                    ingredient.meals.length
                      ? t("ingredients.screen.recipe_count", { count: ingredient.meals.length })
                      : t("ingredients.screen.unused")
                  }
                  link={previewLink({ ingredient: ingredient.id, name: ingredient.name })}
                  action={
                    code === "uncategorized" && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto min-h-11 min-w-11 max-w-[55%] px-0"
                        aria-label={t("ingredients.screen.choose_ingredient_category", {
                          name: ingredient.name,
                        })}
                        onClick={({ currentTarget }) =>
                          openEditor(
                            `/ingredients/${ingredient.id}/edit?section=category`,
                            currentTarget,
                          )
                        }
                      >
                        <Badge
                          variant="secondary"
                          className="bg-accent whitespace-normal text-accent-foreground"
                        >
                          {t("ingredients.screen.choose_category")}
                        </Badge>
                      </Button>
                    )
                  }
                />
              ))}
            </CollectionGroup>
          ))}
        </div>
      )}
    </section>
  );
}
