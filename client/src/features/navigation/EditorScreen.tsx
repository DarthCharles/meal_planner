import { useCallback, useEffect, useRef } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { useBlocker, useLocation, useNavigate, useParams } from "react-router";

import type { Ingredient, Meal } from "@api/types";

import { getSignInRequired } from "../../api";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import type { MergeWarning, RecipeWarning } from "../../types";
import { IngredientForm } from "../ingredients/IngredientForm";
import { MergeWarnings } from "../ingredients/MergeWarnings";
import { MealDialogContent } from "../meals/MealDialogContent";
import { useIngredients, useMealForEditing } from "../meals/queries";
import { RecipeWarnings } from "../meals/RecipeWarnings";
import { EditorDraftContext } from "./EditorDraftContext";
import { routeId, useWorkspaceNavigation } from "./useWorkspaceNavigation";

/** What a save leaves for the editor to show after it reopens on the saved record. */
type SaveResult =
  | { kind: "recipe"; warnings: RecipeWarning[] }
  | { kind: "merge"; source: string; warnings: MergeWarning[] };
type SaveNotice = SaveResult & { key: number };

export function EditorScreen({
  kind,
  create = false,
}: {
  kind: "meal" | "ingredient";
  create?: boolean;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const { finishEditor } = useWorkspaceNavigation();
  const heading = useRef<HTMLHeadingElement>(null);
  const section = new URLSearchParams(location.search).get("section");
  const focusHeadingOnMount = useRef(
    kind !== "ingredient" || (section !== "measurements" && section !== "category"),
  );
  const drafts = useRef(new Set<string>());
  const registerDraft = useCallback((id: string, dirty: boolean) => {
    if (dirty) drafts.current.add(id);
    else drafts.current.delete(id);
  }, []);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      drafts.current.size > 0 && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm(t("editor.discard"))) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker, t]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (drafts.current.size && !getSignInRequired()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  const saved = () => {
    drafts.current.clear();
    finishEditor();
  };
  const notice = location.state?.saveNotice as SaveNotice | undefined;
  /** Reopens the editor on a saved record, showing what its save reported. */
  const reopen = (path: string, saveNotice: SaveResult) => {
    drafts.current.clear();
    navigate(path, {
      replace: true,
      state: { ...location.state, saveNotice: { ...saveNotice, key: Date.now() } },
    });
  };
  const savedMeal = (savedRecord: Meal, warnings: RecipeWarning[]) => {
    if (!warnings.length) saved();
    else reopen(`/meals/${savedRecord.id}/edit`, { kind: "recipe", warnings });
  };
  const merged = (target: Ingredient, source: string, warnings: MergeWarning[]) =>
    reopen(`/ingredients/${target.id}/edit`, { kind: "merge", source, warnings });
  const recordId = routeId(id) ?? "";
  const valid = create || !!recordId;
  const {
    data: meal,
    isPending: loadingMeal,
    error: mealError,
    refetch: retryMeal,
  } = useMealForEditing(recordId, valid && !create && kind === "meal");
  const {
    data: ingredients,
    isPending: loadingIngredients,
    error: ingredientsError,
    refetch: retryIngredients,
  } = useIngredients({ enabled: valid && !create && kind === "ingredient" });
  const ingredient = ingredients?.find((entry) => entry.id === recordId);
  const loading = valid && !create && (kind === "meal" ? loadingMeal : loadingIngredients);
  const error = create ? null : kind === "meal" ? mealError : ingredientsError;
  const blockingError = !!error && !(kind === "meal" ? meal : ingredient);
  const missing =
    !valid || (!create && !loading && !error && !(kind === "meal" ? meal : ingredient));
  const editingMeal = kind === "meal" && !create;
  const title =
    kind === "meal"
      ? t(create ? "meals.dialog.new_favorite" : "meals.details.edit_meal")
      : t(create ? "ingredients.form.add_ingredient_title" : "ingredients.form.edit_ingredient");
  useEffect(() => {
    if (focusHeadingOnMount.current) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, []);
  return (
    <section role="region" aria-labelledby="editor-title" className="pb-xl pt-sm">
      <Button variant="link" className="mb-sm min-h-11 px-0" onClick={finishEditor}>
        <ArrowLeft aria-hidden="true" className="mr-xs size-4" />
        {t("editor.back")}
      </Button>
      <h2
        ref={heading}
        id="editor-title"
        tabIndex={-1}
        className={`mb-sm font-heading font-semibold outline-none ${
          editingMeal
            ? "text-[2rem] leading-tight tracking-[-.04em] text-balance"
            : "text-[32px] tracking-[-.03em]"
        }`}
      >
        {title}
      </h2>
      {!create && (
        <p
          className={`mb-lg text-muted-foreground ${
            editingMeal ? "max-w-prose text-body text-pretty" : "text-sm"
          }`}
        >
          {t(kind === "meal" ? "editor.recipe_scope" : "editor.ingredient_scope")}
        </p>
      )}
      {loading && (
        <p role="status" className={editingMeal ? "text-body text-muted-foreground" : undefined}>
          {t("editor.loading")}
        </p>
      )}
      {error && (
        <div className="mb-md space-y-sm">
          <Notice>{errorMessage(error)}</Notice>
          <Button
            variant="outline"
            onClick={() => void (kind === "meal" ? retryMeal() : retryIngredients())}
          >
            {t("common.try_again")}
          </Button>
        </div>
      )}
      {missing && <Notice>{t("editor.missing")}</Notice>}
      {!loading && !missing && notice?.kind === "recipe" && meal && (
        <RecipeWarnings meal={meal} warnings={notice.warnings} onDone={saved} />
      )}
      {!loading && !missing && notice?.kind === "merge" && ingredient && (
        <MergeWarnings
          ingredient={ingredient}
          source={notice.source}
          warnings={notice.warnings}
          onDone={saved}
        />
      )}
      <EditorDraftContext.Provider value={registerDraft}>
        {!loading &&
          !blockingError &&
          !missing &&
          (kind === "meal" ? (
            <MealDialogContent
              key={notice?.key}
              initialMeal={create ? null : meal!}
              onClose={finishEditor}
              onSaved={savedMeal}
            />
          ) : (
            <IngredientForm
              key={`${ingredient?.id ?? "new"}:${notice?.key ?? ""}`}
              onMerged={merged}
              onCreated={(entry) => {
                drafts.current.clear();
                navigate(`/ingredients/${entry.id}/edit`, { replace: true, state: location.state });
              }}
              ingredient={create ? undefined : ingredient}
              focusCategory={!create && section === "category"}
              close={finishEditor}
              onSaved={saved}
            />
          ))}
      </EditorDraftContext.Provider>
      {(loading || blockingError || missing) && (
        <Button variant="ghost" className="mt-md" onClick={finishEditor}>
          {t("common.cancel")}
        </Button>
      )}
    </section>
  );
}
