import { useEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { useLocation, useNavigate } from "react-router";

import type { Home, MealTypeCode } from "@api/types";

import { ActionBar } from "../../components/ActionBar";
import { Notice } from "../../components/Notice";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { mealTypeCodes, mealTypeLabel } from "../../i18n/labels";
import { useMeals } from "../meals/queries";
import { useHome } from "../menu/queries";
import { useLocalDate } from "../menu/useLocalDate";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { CookbookPeople } from "./CookbookPeople";
import { CookbookRecipes, CookbookRecipeSkeleton } from "./CookbookRecipes";
import { hasRecipesForEveryMealTime, weeklyRecipeShortfalls } from "./planning";
import { useCookbook, useCookbookFinish } from "./queries";

const stepCount = 1 + mealTypeCodes.length;
// A browser reload keeps history.state. Step entries only belong to this page load.
const pageLoad = Date.now();

export function CookbookPage() {
  const today = useLocalDate();
  const { data: home, error, isFetching, refetch } = useHome(today);
  return (
    <CookbookScreen
      home={home}
      homeError={error}
      retryHome={() => void refetch()}
      refreshingHome={isFetching}
    />
  );
}

export function CookbookScreen({
  home,
  homeError,
  refreshingHome,
  retryHome,
  onboarding,
}: {
  home?: Home;
  homeError?: Error | null;
  refreshingHome?: boolean;
  retryHome?: () => void;
  onboarding?: { started: boolean; start: () => void; finish: () => void };
}) {
  const { locale, t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const { openEditor } = useWorkspaceNavigation();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const step =
    onboarding?.started && location.state?.cookbookPageLoad === pageLoad
      ? (location.state.cookbookStep as number)
      : 0;
  const peopleStep = !!onboarding && step === 0;
  const mealTime = onboarding ? mealTypeCodes[step - 1] : undefined;
  const final = !onboarding || step === stepCount - 1;
  const {
    data: recipes,
    error: recipeError,
    isFetching: fetchingRecipes,
    refetch: retryRecipes,
  } = useCookbook(!peopleStep);
  const {
    data: meals,
    error: mealsError,
    isFetching: fetchingMeals,
    refetch: retryMeals,
  } = useMeals({ enabled: !peopleStep && !!home?.has_meals });
  const {
    mutate: finish,
    error: finishError,
    isPending: finishing,
    variables: attempted,
    reset: resetFinish,
  } = useCookbookFinish();
  // What the standalone cookbook's household already had when it opened stays in My Meals.
  const [earlierMeals, setEarlierMeals] = useState<ReadonlySet<string>>();
  if (!onboarding && !earlierMeals && home && (!home.has_meals || meals))
    setEarlierMeals(new Set(meals?.map(({ id }) => id)));
  const ownRecipes =
    onboarding || earlierMeals
      ? (meals ?? []).filter(
          ({ id }) => !earlierMeals?.has(id) && !recipes?.some(({ meal_id }) => meal_id === id),
        )
      : [];
  const copyError = final ? finishError : null;
  const progress = t("cookbook.step_progress", { step: step + 1, total: stepCount });
  const candidateRecipes = (recipes ?? []).filter(
    ({ code, meal_id }) => selected.has(code) && !meal_id,
  );
  const availableRecipes = [...(meals ?? []), ...candidateRecipes];
  const count = mealTime
    ? availableRecipes.filter(({ meal_types }) => meal_types.includes(mealTime)).length
    : candidateRecipes.length;
  const hasMealTimeRecipes = hasRecipesForEveryMealTime(availableRecipes);
  const canPlan = !!home && !home.current_menu && hasMealTimeRecipes;
  // With nothing to copy, the last button still plans the week or leaves for Home.
  const planOnly = !candidateRecipes.length && canPlan && (!!onboarding || ownRecipes.length > 0);
  const goHome =
    !!onboarding &&
    !candidateRecipes.length &&
    !canPlan &&
    (!!meals?.length || !!home?.current_menu);
  const readError = recipeError ?? homeError ?? mealsError;
  const waiting = !recipes || !home || (home.has_meals && !home.current_menu && !meals);
  const retrying = fetchingRecipes || refreshingHome || fetchingMeals;
  const skipping = !final && count === 0;

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function next() {
    if (step === 0) onboarding?.start();
    navigate(location.pathname, { state: { cookbookPageLoad: pageLoad, cookbookStep: step + 1 } });
  }

  function leave(menuId?: string) {
    onboarding?.finish();
    navigate("/", { replace: true, state: { cookbookFinished: true, cookbookMenuId: menuId } });
  }

  function toggle(code: string) {
    if (finishError) resetFinish();
    setSelected((current) => {
      const nextSelection = new Set(current);
      if (nextSelection.has(code)) nextSelection.delete(code);
      else nextSelection.add(code);
      return nextSelection;
    });
  }

  function advance() {
    if (finishing) return;
    if (!final) next();
    else if (goHome) leave();
    else {
      const payload =
        copyError && attempted
          ? attempted.payload
          : { codes: candidateRecipes.map(({ code }) => code), locale };
      finish({ payload, plan: hasMealTimeRecipes }, { onSuccess: (planned) => leave(planned?.id) });
    }
  }

  function retryRead() {
    if (recipeError) void retryRecipes();
    if (homeError) retryHome?.();
    if (mealsError) void retryMeals();
  }

  const stepBar = onboarding && (
    <div aria-hidden="true" className="mb-lg flex gap-xs">
      {Array.from({ length: stepCount }, (_, index) => (
        <span
          key={index}
          className={`h-2xs flex-1 rounded-full ${index <= step ? "bg-primary" : "bg-secondary"}`}
        />
      ))}
    </div>
  );
  const sectionProps = {
    "aria-labelledby": "cookbook-title",
    // App hides its header while this is on the page.
    "data-onboarding": !!onboarding || undefined,
    className: "mx-auto flex w-full max-w-[860px] grow flex-col",
  };

  if (peopleStep) {
    return (
      <section {...sectionProps}>
        <CookbookPeople heading={heading} progress={progress} stepBar={stepBar} onNext={next} />
      </section>
    );
  }

  const groups: readonly MealTypeCode[] = mealTime ? [mealTime] : mealTypeCodes;
  const fields = copyError ? Object.values(fieldErrorMessages(copyError)) : [];
  const repeats = !onboarding && canPlan && weeklyRecipeShortfalls(availableRecipes).length > 0;
  const selectedSummary = t("cookbook.selected", { count });
  const footerMessage = mealTime
    ? t("cookbook.selected_goal", { count })
    : repeats
      ? `${selectedSummary}. ${t("cookbook.repeats")}`
      : selectedSummary;

  return (
    <section {...sectionProps}>
      {stepBar}
      <header className="mb-md">
        <h2
          ref={heading}
          tabIndex={-1}
          id="cookbook-title"
          aria-describedby={onboarding ? "cookbook-progress" : undefined}
          className="m-0 text-title text-balance outline-none desktop:text-display"
        >
          {t(mealTime ? `cookbook.steps.${mealTime}` : "cookbook.title")}
        </h2>
        {onboarding && (
          <p id="cookbook-progress" role="status" className="sr-only">
            {progress}
          </p>
        )}
        <p className="mt-2xs mb-0 text-body text-muted">
          {t(onboarding ? "cookbook.goal" : "cookbook.description")}
        </p>
        <div className="-ms-xl mt-2xs flex">
          <Button
            size="lg"
            variant="link"
            disabled={finishing}
            onClick={({ currentTarget }) => openEditor("/meals/new", currentTarget, mealTime)}
          >
            {t("cookbook.write_recipe")}
          </Button>
        </div>
      </header>

      {readError && (
        <div className="mb-md grid justify-items-start gap-xs">
          <Notice>{errorMessage(readError)}</Notice>
          <Button variant="outline" size="lg" disabled={retrying} onClick={retryRead}>
            {t("common.try_again")}
          </Button>
        </div>
      )}
      <div className="mb-md grid gap-lg">
        {groups.map((type) => {
          const own = ownRecipes.filter(({ meal_types }) => meal_types.includes(type));
          if (!recipes && !own.length) return null;
          return (
            <section key={type} aria-label={mealTime ? undefined : mealTypeLabel(type)}>
              {!mealTime && <h3 className="mt-0 mb-xs text-subtitle">{mealTypeLabel(type)}</h3>}
              <CookbookRecipes
                own={own}
                recipes={recipes?.filter((recipe) => recipe.meal_types.includes(type)) ?? []}
                mealTime={type}
                selected={selected}
                onToggle={toggle}
                busy={finishing}
              />
            </section>
          );
        })}
        {!recipes && !readError && <CookbookRecipeSkeleton />}
      </div>

      <ActionBar>
        <ResponsiveActions
          feedback={
            copyError ? (
              <Notice>{fields.length ? fields.join(" ") : errorMessage(copyError)}</Notice>
            ) : (
              <p role="status" className="m-0 text-label text-muted empty:sr-only">
                {!waiting && !finishing && footerMessage}
              </p>
            )
          }
        >
          {onboarding && (
            <Button
              size="lg"
              variant="outline"
              className="min-w-0 whitespace-normal"
              disabled={finishing}
              onClick={() => navigate(-1)}
            >
              {t("cookbook.back")}
            </Button>
          )}
          <Button
            size="lg"
            variant={skipping ? "secondary" : "default"}
            className="min-w-0 whitespace-normal"
            aria-disabled={finishing || undefined}
            aria-busy={finishing || undefined}
            disabled={
              !finishing &&
              (waiting ||
                (final
                  ? !copyError && !candidateRecipes.length && !planOnly && !goHome
                  : fetchingRecipes || !!readError))
            }
            onClick={advance}
          >
            {finishing
              ? t("cookbook.finishing")
              : copyError
                ? t("cookbook.retry")
                : final
                  ? t(
                      goHome
                        ? "cookbook.go_home"
                        : canPlan
                          ? "cookbook.add_and_plan"
                          : "cookbook.add_recipes",
                    )
                  : skipping
                    ? t("cookbook.skip")
                    : t("cookbook.continue", { count })}
          </Button>
        </ResponsiveActions>
      </ActionBar>
    </section>
  );
}
