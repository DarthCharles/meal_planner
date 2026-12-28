import { useEffect, useRef, useState } from "react";

import { Button } from "@darthcharles/greda";
import { useLocation, useNavigate } from "react-router";

import type { Home, MealTypeCode } from "@api/types";

import { Notice } from "../../components/Notice";
import { formatList, useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { mealTypeCodes, mealTypeLabel } from "../../i18n/labels";
import { useMeals } from "../meals/queries";
import { useHome } from "../menu/queries";
import { useLocalDate } from "../menu/useLocalDate";
import { useWorkspaceNavigation } from "../navigation/useWorkspaceNavigation";
import { CookbookRecipes, CookbookRecipeSkeleton } from "./CookbookRecipes";
import { CookbookWelcome } from "./CookbookWelcome";
import { mealTimeShortfall } from "./planning";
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
  const welcome = onboarding && step === 0;
  const mealTime = onboarding ? mealTypeCodes[step - 1] : undefined;
  const final = !onboarding || step === stepCount - 1;
  const {
    data: recipes,
    error: recipeError,
    isFetching: fetchingRecipes,
    refetch: retryRecipes,
  } = useCookbook(!welcome);
  const {
    data: meals,
    error: mealsError,
    isFetching: fetchingMeals,
    refetch: retryMeals,
  } = useMeals({ enabled: !welcome && !!home?.has_meals && !home.current_menu });
  const {
    mutate: finish,
    error: finishError,
    isPending: finishing,
    variables: attempted,
    reset: resetFinish,
  } = useCookbookFinish();
  const copyError = final ? finishError : null;
  const progress = t("cookbook.step_progress", { step: step + 1, total: stepCount });
  const candidateRecipes = (recipes ?? []).filter(
    ({ code, meal_id }) => selected.has(code) && !meal_id,
  );
  const count = mealTime
    ? candidateRecipes.filter(({ meal_types }) => meal_types.includes(mealTime)).length
    : candidateRecipes.length;
  const availableRecipes = [...(meals ?? []), ...candidateRecipes];
  const shortfall = mealTimeShortfall(availableRecipes);
  const canPlan = !!home && !home.current_menu && !shortfall;
  const readError = recipeError ?? homeError ?? mealsError;
  const waiting = !recipes || !home || (home.has_meals && !home.current_menu && !meals);
  const retrying = fetchingRecipes || refreshingHome || fetchingMeals;

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function next() {
    if (welcome) onboarding?.start();
    navigate(location.pathname, { state: { cookbookPageLoad: pageLoad, cookbookStep: step + 1 } });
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
    if (!final) {
      next();
      return;
    }
    const payload =
      copyError && attempted
        ? attempted.payload
        : { codes: candidateRecipes.map(({ code }) => code), locale };
    if (!payload.codes.length) return;
    finish(
      { payload, plan: !shortfall },
      {
        onSuccess: (planned) => {
          onboarding?.finish();
          navigate("/", {
            replace: true,
            state: { cookbookFinished: true, cookbookMenuId: planned?.id },
          });
        },
      },
    );
  }

  function retryRead() {
    if (recipeError) void retryRecipes();
    if (homeError) retryHome?.();
    if (mealsError) void retryMeals();
  }

  const writeRecipe = (
    <Button
      size="lg"
      variant="link"
      className="scroll-mb-32"
      disabled={finishing}
      onClick={({ currentTarget }) => openEditor("/meals/new", currentTarget)}
    >
      {t("cookbook.write_recipe")}
    </Button>
  );
  if (welcome) {
    return (
      <CookbookWelcome
        heading={heading}
        progress={progress}
        onStart={next}
        writeRecipe={writeRecipe}
      />
    );
  }

  const groups: readonly MealTypeCode[] = mealTime ? [mealTime] : mealTypeCodes;
  const fields = copyError ? Object.values(fieldErrorMessages(copyError)) : [];
  const coveredCount = mealTime
    ? availableRecipes.filter((recipe) => recipe.meal_types.includes(mealTime)).length
    : count;
  const repeats =
    !onboarding &&
    canPlan &&
    mealTypeCodes.some(
      (type) => availableRecipes.filter((recipe) => recipe.meal_types.includes(type)).length < 7,
    );
  const selectedSummary = t("cookbook.selected", { count });
  const footerMessage =
    !onboarding && !count
      ? t("cookbook.select_help")
      : final && !home?.current_menu && shortfall
        ? t("cookbook.missing", { mealTimes: formatList(shortfall.map(mealTypeLabel)) })
        : mealTime
          ? t("cookbook.selected_goal", { count: coveredCount })
          : repeats
            ? `${selectedSummary}. ${t("cookbook.repeats")}`
            : selectedSummary;

  return (
    <section
      aria-labelledby="cookbook-title"
      className="mx-auto flex w-full max-w-[860px] grow flex-col"
    >
      {onboarding && (
        <div aria-hidden="true" className="mb-lg flex gap-xs">
          {mealTypeCodes.map((type, index) => (
            <span
              key={type}
              className={`h-2xs flex-1 rounded-full ${index <= step ? "bg-primary" : "bg-secondary"}`}
            />
          ))}
          <span className={`h-2xs flex-1 rounded-full ${final ? "bg-primary" : "bg-secondary"}`} />
        </div>
      )}
      <header className="mb-lg">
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
      </header>

      {readError && (
        <div className="mb-md grid justify-items-start gap-xs">
          <Notice>{errorMessage(readError)}</Notice>
          <Button variant="outline" size="lg" disabled={retrying} onClick={retryRead}>
            {t("common.try_again")}
          </Button>
        </div>
      )}
      {waiting && !readError && <CookbookRecipeSkeleton />}
      <div className="grid gap-lg">
        {recipes &&
          groups.map((type) => (
            <section key={type} aria-label={mealTime ? undefined : mealTypeLabel(type)}>
              {!mealTime && <h3 className="mt-0 mb-xs text-subtitle">{mealTypeLabel(type)}</h3>}
              <CookbookRecipes
                recipes={recipes.filter((recipe) => recipe.meal_types.includes(type))}
                mealTime={type}
                selected={selected}
                onToggle={toggle}
                busy={finishing}
              />
            </section>
          ))}
      </div>

      <div className="mb-md flex flex-wrap items-center justify-between gap-x-xs">
        <div className="-ms-xl">{writeRecipe}</div>
        {onboarding && !final && !count && !!recipes && !finishing && (
          <Button size="lg" variant="link" onClick={next}>
            {t("cookbook.skip_step")}
          </Button>
        )}
      </div>

      <footer
        data-page-footer
        className="sticky bottom-0 z-10 -mx-md mt-auto border-t border-secondary bg-background px-md pt-sm pb-[max(env(safe-area-inset-bottom),var(--space-sm))] tablet:mx-0 tablet:px-0 [@media(max-height:420px)]:static"
      >
        {copyError && (
          <div className="mb-xs">
            <Notice>{fields.length ? fields.join(" ") : errorMessage(copyError)}</Notice>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-xs tablet:flex-nowrap">
          <p
            role="status"
            className="m-0 w-full text-label text-muted tablet:ml-auto tablet:w-auto"
          >
            {!waiting && !finishing && !copyError && footerMessage}
          </p>
          {onboarding && (
            <Button
              size="lg"
              variant="outline"
              className="tablet:order-first"
              disabled={finishing}
              onClick={() => navigate(-1)}
            >
              {t("cookbook.back")}
            </Button>
          )}
          <Button
            size="lg"
            className={`max-w-full flex-1 whitespace-normal tablet:flex-none ${final ? "max-[374px]:basis-full" : ""}`}
            aria-disabled={finishing || undefined}
            aria-busy={finishing || undefined}
            disabled={
              !finishing && (waiting || (final ? !copyError && !candidateRecipes.length : !count))
            }
            onClick={advance}
          >
            {finishing
              ? t("cookbook.finishing")
              : copyError
                ? t("common.try_again")
                : final
                  ? t(canPlan ? "cookbook.add_and_plan" : "cookbook.add_recipes")
                  : t("cookbook.continue", { count })}
          </Button>
        </div>
      </footer>
    </section>
  );
}
