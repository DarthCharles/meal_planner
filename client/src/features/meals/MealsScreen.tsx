import { type CSSProperties, type MouseEvent, useLayoutEffect, useRef, useState } from "react";

import {
  Badge,
  Button,
  IndexRail,
  IndexRailItem,
  ToggleGroup,
  ToggleGroupItem,
} from "@darthcharles/greda";

import type { Meal } from "@api/types";

import { CollectionEmpty } from "../../components/CollectionEmpty";
import { CollectionError } from "../../components/CollectionError";
import { CollectionGroup } from "../../components/CollectionGroup";
import { CollectionHeader } from "../../components/CollectionHeader";
import { CollectionRow } from "../../components/CollectionRow";
import { CollectionRowsSkeleton } from "../../components/CollectionRowsSkeleton";
import { searchableName } from "../../components/collectionSearch";
import { CollectionToolbar } from "../../components/CollectionToolbar";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { mealTypeCodes, mealTypeColorClassName, mealTypeLabel } from "./mealTypes";
import { useArchivedMeals, useMeals } from "./queries";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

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

function groupId(letter: string) {
  return `recipes-${letter === "#" ? "other" : letter}`;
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
  const [{ height: toolbarHeight, pinned: toolbarPinned }, setToolbarLayout] = useState({
    height: 0,
    pinned: false,
  });
  const [activeGroupId, setActiveGroupId] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const jump = useRef<{ id: string; scrollY: number; alignOnPin: boolean }>();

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
  const orderedLetters = groups.has("#") ? [...alphabet, "#"] : alphabet;
  const letters = orderedLetters.filter((letter) => groups.has(letter));
  const isFiltered = !!query || filter !== "all";
  const rail = isFiltered ? letters : orderedLetters;
  const groupLetters = letters.join("");
  const currentLetter = letters.find((letter) => groupId(letter) === activeGroupId) ?? letters[0];
  const count = t("meals.screen.recipe_count", { count: filtered.length });
  const filterLabel = filter !== "all" ? mealTypeLabel(filter) : undefined;
  const addRecipe = ({ currentTarget }: MouseEvent<HTMLButtonElement>) =>
    openEditor("/meals/new", currentTarget);
  const clearFilters = () => {
    setSearch("");
    setFilter("all");
  };

  useLayoutEffect(() => {
    const target = jump.current;
    if (!toolbarPinned || !target?.alignOnPin || target.scrollY !== window.scrollY) return;
    // A jump from the top can collapse the toolbar. Align it to the new visible edge.
    document.getElementById(target.id)?.scrollIntoView({ block: "start" });
    target.scrollY = window.scrollY;
    target.alignOnPin = false;
  }, [toolbarHeight, toolbarPinned]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const syncActiveGroup = () => {
      const firstGroup = list.firstElementChild;
      if (!firstGroup) return;
      if (jump.current?.scrollY === window.scrollY && document.getElementById(jump.current.id)) {
        setActiveGroupId(jump.current.id);
        return;
      }
      jump.current = undefined;

      // Use the same line that scrollIntoView uses for the letter jumps.
      const readingLine = Number.parseFloat(getComputedStyle(firstGroup).scrollMarginTop) + 1;
      let current = firstGroup;
      for (const group of list.children) {
        if (group.getBoundingClientRect().top > readingLine) break;
        current = group;
      }
      setActiveGroupId(current.id);
    };

    syncActiveGroup();
    const resize = new ResizeObserver(syncActiveGroup);
    resize.observe(list);
    window.addEventListener("scroll", syncActiveGroup, { passive: true });
    window.addEventListener("resize", syncActiveGroup);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", syncActiveGroup);
      window.removeEventListener("resize", syncActiveGroup);
    };
  }, [groupLetters, archived, toolbarHeight]);

  useLayoutEffect(() => {
    const rail = railRef.current;
    const activeLink = rail?.querySelector('[aria-current="location"]');
    if (!rail || !activeLink || rail.scrollHeight <= rail.clientHeight) return;
    const railBounds = rail.getBoundingClientRect();
    const linkBounds = activeLink.getBoundingClientRect();
    if (linkBounds.top < railBounds.top) rail.scrollTop += linkBounds.top - railBounds.top;
    if (linkBounds.bottom > railBounds.bottom)
      rail.scrollTop += linkBounds.bottom - railBounds.bottom;
  }, [currentLetter]);

  return (
    <section
      aria-labelledby="meals-title"
      className="min-w-0 pb-xl"
      style={{ "--collection-toolbar-height": `${toolbarHeight}px` } as CSSProperties}
    >
      <CollectionToolbar
        onLayoutChange={setToolbarLayout}
        header={
          <CollectionHeader
            titleId="meals-title"
            title={t(archived ? "meals.screen.archived_title" : "meals.screen.title")}
            count={
              meals &&
              (filterLabel
                ? t("collection.filtered_count", { count, filters: filterLabel })
                : count)
            }
            actionLabel={t("meals.screen.add_recipe")}
            onAdd={addRecipe}
          />
        }
        search={
          meals?.length
            ? {
                label: t("meals.screen.search_recipes"),
                placeholder: t("collection.search_count", {
                  entries: t("meals.screen.recipe_count", { count: meals.length }),
                }),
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
      />
      {(archived || !!archivedMeals?.length || archiveError) && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="link"
            className="min-h-11 px-0"
            onClick={() => setArchived(!archived)}
          >
            {archived
              ? t("meals.screen.active_recipes")
              : archivedMeals?.length
                ? t("meals.screen.archived_count", { count: archivedMeals.length })
                : t("meals.screen.archived_title")}
          </Button>
        </div>
      )}
      {error && (
        <CollectionError
          message={errorMessage(error)}
          retryLabel={t("common.try_again")}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      )}
      {loading && <CollectionRowsSkeleton label={t("meals.screen.loading_meals_label")} />}
      {meals && !meals.length && (
        <CollectionEmpty
          title={t(archived ? "meals.screen.empty_archived" : "meals.screen.empty_library")}
          description={archived ? undefined : t("meals.screen.first_recipe")}
          action={archived ? undefined : { label: t("meals.screen.add_recipe"), run: addRecipe }}
        />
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
      {!!letters.length && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2xs tablet:gap-xs">
          <div
            ref={listRef}
            aria-label={t("meals.screen.meal_library")}
            role="region"
            className="grid min-w-0 gap-sm wide:gap-md"
          >
            {letters.map((letter) => (
              <CollectionGroup key={letter} id={groupId(letter)} title={letter}>
                {groups.get(letter)?.map((meal) => (
                  <CollectionRow
                    key={meal.id}
                    name={meal.name}
                    link={previewLink({ meal: meal.id, name: meal.name })}
                    marker={meal.meal_types.map((type) => (
                      <Badge
                        key={type}
                        variant="secondary"
                        className={`whitespace-normal uppercase ${mealTypeColorClassName(type)}`}
                      >
                        {mealTypeLabel(type)}
                      </Badge>
                    ))}
                  />
                ))}
              </CollectionGroup>
            ))}
          </div>
          <div
            ref={railRef}
            className="sticky top-(--collection-toolbar-height) max-h-[calc(100dvh-var(--collection-toolbar-height))] overflow-y-auto"
          >
            <IndexRail aria-label={t("meals.screen.letter_index")}>
              {rail.map((letter) => (
                <IndexRailItem
                  key={letter}
                  href={`#${groupId(letter)}`}
                  disabled={!groups.has(letter)}
                  active={letter === currentLetter}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    const heading = document.getElementById(groupId(letter));
                    if (!heading) return;
                    event.preventDefault();
                    heading.focus({ preventScroll: true });
                    heading.scrollIntoView({ block: "start" });
                    jump.current = {
                      id: heading.id,
                      scrollY: window.scrollY,
                      alignOnPin: !toolbarPinned,
                    };
                    setActiveGroupId(heading.id);
                  }}
                >
                  {letter}
                </IndexRailItem>
              ))}
            </IndexRail>
          </div>
        </div>
      )}
    </section>
  );
}
