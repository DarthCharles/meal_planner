import { type MouseEvent, useLayoutEffect, useRef, useState } from "react";

import { Badge, Button, Skeleton, ToggleGroup, ToggleGroupItem } from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { CollectionEmpty } from "../../components/CollectionEmpty";
import { CollectionError } from "../../components/CollectionError";
import { CollectionGroup, CollectionGroups } from "../../components/CollectionGroup";
import { CollectionHeader } from "../../components/CollectionHeader";
import { CollectionRow } from "../../components/CollectionRow";
import { CollectionRowsSkeleton } from "../../components/CollectionRowsSkeleton";
import { CollectionScreen } from "../../components/CollectionScreen";
import { searchableName } from "../../components/collectionSearch";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { FirstRecipeInvitation } from "./FirstRecipeInvitation";
import { LetterRail, recipeGroupId } from "./LetterRail";
import { mealTypeCodes, mealTypeColorClassName, mealTypeLabel } from "./mealTypes";
import { useArchivedMeals, useMeals } from "./queries";

const pendingLetters = ["A", "B", "C", "D"];
const recipeGroupOrder = "ABCDEFGHIJKLMNOPQRSTUVWXYZ#".split("");

function recipeGroups(meals: Meal[]) {
  const groups = new Map<string, Meal[]>();
  for (const meal of meals) {
    const initial = searchableName(meal.name.trim()).charAt(0).toUpperCase();
    const letter = /^[A-Z]$/.test(initial) ? initial : "#";
    const group = groups.get(letter) ?? [];
    group.push(meal);
    groups.set(letter, group);
  }
  return groups;
}

export function MealsScreen() {
  const { t } = useI18n();
  const { openEditor, previewLink } = useWorkspaceNavigation();
  const {
    data: activeMeals,
    isPending: activeLoading,
    error: activeError,
    isFetching: activeFetching,
    refetch: refetchActive,
  } = useMeals();
  const {
    data: archivedMeals,
    isPending: archivedLoading,
    error: archiveError,
    isFetching: archiveFetching,
    refetch: refetchArchive,
  } = useArchivedMeals();
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  // Switching to or from the invitation replaces the pressed button, so focus follows it.
  const archiveButton = useRef<HTMLButtonElement>(null);
  const switched = useRef(false);
  useLayoutEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    const next = archiveButton.current ?? document.getElementById("meals-title");
    next?.focus({ preventScroll: true });
  }, [archived]);

  const meals = archived ? archivedMeals : activeMeals;
  const loading = archived ? archivedLoading : activeLoading;
  const error = archived ? archiveError : activeError;
  const isFetching = archived ? archiveFetching : activeFetching;
  const refetch = archived ? refetchArchive : refetchActive;
  const query = searchableName(search.trim());
  const filtered = (meals ?? []).filter(
    (meal) =>
      (filter === "all" || meal.meal_types.some((type) => type === filter)) &&
      searchableName(meal.name).includes(query),
  );
  const groups = recipeGroups(filtered);
  const letters = recipeGroupOrder.filter((letter) => groups.has(letter));
  const count = t("meals.screen.recipe_count", { count: filtered.length });
  const filterLabel = filter !== "all" ? mealTypeLabel(filter) : undefined;
  const addRecipe = ({ currentTarget }: MouseEvent<HTMLButtonElement>) =>
    openEditor("/meals/new", currentTarget);
  const clearFilters = () => {
    setSearch("");
    setFilter("all");
  };
  const archiveToggle = (archived || !!archivedMeals?.length || archiveError) && (
    <div className="flex justify-end">
      <Button
        ref={archiveButton}
        type="button"
        variant="link"
        onClick={() => {
          switched.current = true;
          setArchived(!archived);
        }}
      >
        {archived
          ? t("meals.screen.active_recipes")
          : archivedMeals?.length
            ? t("meals.screen.archived_count", { count: archivedMeals.length })
            : t("meals.screen.archived_title")}
      </Button>
    </div>
  );

  if (!archived && !activeError && activeMeals && !activeMeals.length) {
    return (
      <section aria-labelledby="meals-title" className="flex grow flex-col">
        <h2 id="meals-title" tabIndex={-1} className="sr-only">
          {t("meals.screen.title")}
        </h2>
        <FirstRecipeInvitation titleAs="h3">{archiveToggle}</FirstRecipeInvitation>
      </section>
    );
  }

  return (
    <CollectionScreen
      titleId="meals-title"
      header={
        <CollectionHeader
          titleId="meals-title"
          title={t(archived ? "meals.screen.archived_title" : "meals.screen.title")}
          pending={loading}
          count={
            meals &&
            (filterLabel ? t("collection.filtered_count", { count, filters: filterLabel }) : count)
          }
          actionLabel={t("meals.screen.add_recipe")}
          onAdd={addRecipe}
        />
      }
      search={
        loading || !!meals?.length
          ? {
              label: t("meals.screen.search_recipes"),
              placeholder: meals
                ? t("collection.search_count", {
                    entries: t("meals.screen.recipe_count", { count: meals.length }),
                  })
                : t("meals.screen.search_recipes"),
              value: search,
              onChange: setSearch,
              filters: (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  aria-label={t("meals.form.meal_time")}
                  value={filter}
                  onValueChange={(value) => value && setFilter(value)}
                >
                  {["all", ...mealTypeCodes].map((type) => (
                    <ToggleGroupItem key={type} value={type}>
                      {type === "all" ? t("collection.all") : mealTypeLabel(type)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              ),
            }
          : undefined
      }
    >
      {archiveToggle}
      {error && (
        <CollectionError
          message={errorMessage(error)}
          retryLabel={t("common.try_again")}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      )}
      {archived && meals && !meals.length && (
        <CollectionEmpty title={t("meals.screen.empty_archived")} />
      )}
      {!!meals?.length && !letters.length && (
        <CollectionEmpty
          title={
            search.trim()
              ? t("collection.no_search_results", { search: search.trim() })
              : t("meals.screen.no_recipes")
          }
          description={
            filterLabel ? t("collection.current_filters", { filters: filterLabel }) : undefined
          }
          action={{ label: t("collection.clear_filters"), run: clearFilters }}
        />
      )}
      {(loading || letters.length > 0) && (
        <div
          role={loading ? "status" : undefined}
          aria-label={loading ? t("meals.screen.loading_meals_label") : undefined}
          className="flex gap-xs"
        >
          <CollectionGroups label={loading ? undefined : t("meals.screen.meal_library")}>
            {loading
              ? pendingLetters.map((letter) => (
                  <CollectionGroup key={letter} pending>
                    <CollectionRowsSkeleton
                      count={1}
                      marker={
                        <div className="relative flex">
                          <Badge variant="secondary" className="invisible">
                            {mealTypeLabel("breakfast")}
                          </Badge>
                          <Skeleton className="absolute inset-0" />
                        </div>
                      }
                    />
                  </CollectionGroup>
                ))
              : letters.map((letter) => (
                  <CollectionGroup key={letter} id={recipeGroupId(letter)} title={letter}>
                    {groups.get(letter)?.map((meal) => (
                      <CollectionRow
                        key={meal.id}
                        name={meal.name}
                        link={previewLink({ meal: meal.id, name: meal.name })}
                        marker={meal.meal_types.map((type) => (
                          <Badge
                            key={type}
                            variant="secondary"
                            className={`whitespace-normal ${mealTypeColorClassName(type)}`}
                          >
                            {mealTypeLabel(type)}
                          </Badge>
                        ))}
                      />
                    ))}
                  </CollectionGroup>
                ))}
          </CollectionGroups>
          <LetterRail letters={loading ? pendingLetters : letters} pending={loading} />
        </div>
      )}
    </CollectionScreen>
  );
}
