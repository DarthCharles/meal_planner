import { useCallback, useEffect, useRef } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";

import type { Meal } from "@api/types";

import { useDialog } from "../../components/dialog/useDialog";
import { Notice } from "../../components/Notice";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import type { RecipeWarning } from "../../types";
import { IngredientForm } from "../ingredients/IngredientForm";
import { MealEditor } from "../meals/MealEditor";
import { useIngredients, useMealForEditing } from "../meals/queries";
import { RecipeWarnings } from "../meals/RecipeWarnings";
import { EditorDraftContext } from "./EditorDraftContext";
import { useDiscardGuard } from "./useDiscardGuard";
import { editorBackground, routeId, useWorkspaceNavigation } from "./useWorkspaceNavigation";

/** What a recipe save leaves for the editor to show after it reopens on the saved recipe. */
type SaveNotice = { warnings: RecipeWarning[]; key: number };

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
  const { focusWhenClosed } = useDialog();
  const heading = useRef<HTMLHeadingElement>(null);
  const section = new URLSearchParams(location.search).get("section");
  const focusHeadingOnMount = useRef(kind !== "ingredient" || section !== "category");
  const drafts = useRef(new Set<string>());
  const registerDraft = useCallback((id: string, dirty: boolean) => {
    if (dirty) drafts.current.add(id);
    else drafts.current.delete(id);
  }, []);
  useDiscardGuard(
    useCallback(() => drafts.current.size > 0, []),
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
  );
  const saved = () => {
    drafts.current.clear();
    finishEditor();
  };
  const notice = location.state?.saveNotice as SaveNotice | undefined;
  /** Leaves the editor, or reopens it on the saved recipe to show what its save reported. */
  const savedMeal = async (savedRecord: Meal, warnings: RecipeWarning[]) => {
    drafts.current.clear();
    // Recipes written from the cookbook flow open in My Meals after saving.
    const background = editorBackground(location);
    const toMyMeals = create && !!background && background.pathname !== "/meals";
    if (toMyMeals) await navigate("/meals", { replace: true });
    if (warnings.length) {
      // Over My meals, so that every way out of the editor ends there.
      navigate(`/meals/${savedRecord.id}/edit`, {
        replace: !toMyMeals,
        state: {
          ...(toMyMeals ? { editorOrigin: { pathname: "/meals" } } : location.state),
          saveNotice: { warnings, key: Date.now() },
        },
      });
    } else if (!toMyMeals) finishEditor();
  };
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
  useEffect(() => {
    if (!focusHeadingOnMount.current) return;
    window.scrollTo(0, 0);
    // A sheet that led here still holds the focus until it has closed.
    return focusWhenClosed(heading.current!);
  }, [focusWhenClosed]);
  if (kind === "ingredient" && !create && ingredient?.listed)
    return <Navigate to={`/ingredients?ingredient=${ingredient.id}`} replace />;
  const title =
    kind === "meal"
      ? t(create ? "meals.dialog.new_favorite" : "meals.details.edit_meal")
      : t(create ? "ingredients.form.add_ingredient_title" : "ingredients.form.edit_ingredient");

  return (
    <section
      role="region"
      aria-labelledby="editor-title"
      className="flex grow flex-col pb-xl has-[[data-page-footer]]:pb-0"
    >
      <Button variant="link" className="mb-sm self-start" onClick={finishEditor}>
        <ArrowLeft aria-hidden="true" className="mr-xs size-4" />
        {t("editor.back")}
      </Button>
      <h2
        ref={heading}
        id="editor-title"
        tabIndex={-1}
        className="mb-sm text-title text-balance outline-none"
      >
        {title}
      </h2>
      {!create && (
        <p className="mb-lg text-sm text-muted-foreground">
          {t(kind === "meal" ? "editor.recipe_scope" : "editor.ingredient_scope")}
        </p>
      )}
      {loading && <p role="status">{t("editor.loading")}</p>}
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
      {!loading && !missing && notice && meal && (
        <RecipeWarnings meal={meal} warnings={notice.warnings} onDone={saved} />
      )}
      <EditorDraftContext.Provider value={registerDraft}>
        {kind === "meal" ? (
          <MealEditor
            record={
              create
                ? { status: "new" }
                : !loading && meal
                  ? { status: "edit", meal }
                  : { status: "unavailable" }
            }
            formKey={notice?.key}
            onClose={finishEditor}
            onSaved={savedMeal}
          />
        ) : !loading && !blockingError && !missing ? (
          <IngredientForm
            key={ingredient?.id ?? "new"}
            ingredient={create ? undefined : ingredient}
            initialName={new URLSearchParams(location.search).get("name") ?? undefined}
            focusCategory={!create && section === "category"}
            close={finishEditor}
            onDeleted={saved}
            onCreated={(entry) => {
              drafts.current.clear();
              // Open the new ingredient, where the household says how it buys it.
              navigate(`/ingredients?ingredient=${entry.id}`, { replace: true });
            }}
          />
        ) : null}
      </EditorDraftContext.Provider>
      {kind === "ingredient" && (loading || blockingError || missing) && (
        <Button variant="outline" size="lg" className="mt-md self-start" onClick={finishEditor}>
          {t("common.cancel")}
        </Button>
      )}
    </section>
  );
}
