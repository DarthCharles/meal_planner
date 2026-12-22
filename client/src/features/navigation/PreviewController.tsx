import { useEffect, useRef } from "react";

import { Button } from "@darthcharles/greda";
import { ArrowLeft } from "@darthcharles/greda/icons";
import { useLocation, useNavigate } from "react-router";

import { useDialog } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import { ingredientName } from "../../ingredientNames";
import { IngredientUsage } from "../ingredients/IngredientUsage";
import { MealDetailsContent } from "../meals/MealDetailsContent";
import { useIngredients, useMeal } from "../meals/queries";
import { IngredientMenuMeals } from "../menu/IngredientMenuMeals";
import {
  isEditorPath,
  routeId,
  shoppingListMenuId,
  useWorkspaceNavigation,
} from "./useWorkspaceNavigation";

export function PreviewController() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { openDialog, closeDialog } = useDialog();
  const { openEditor } = useWorkspaceNavigation();
  const opener = useRef<HTMLElement | null>(null);
  const previousMeal = useRef<string>();
  const params = new URLSearchParams(location.search);
  const mealId = routeId(params.get("meal"));
  const ingredientId = routeId(params.get("ingredient"));
  const menuId = shoppingListMenuId(location.pathname);
  const editing = isEditorPath(location.pathname);
  const { data: ingredients } = useIngredients({ enabled: false });
  const ingredient = ingredients?.find((entry) => entry.id === ingredientId);
  // An unknown ID in a followed link stays, to say the ingredient is missing.
  const shownIngredient = useRef<string>();
  if (ingredient) shownIngredient.current = ingredient.id;
  const catalogItemRemoved =
    location.pathname === "/ingredients" &&
    (!!location.state?.previewParent || shownIngredient.current === ingredientId) &&
    !!ingredientId &&
    !!ingredients &&
    !ingredient;
  useEffect(() => {
    if (editing || (!mealId && !ingredientId)) {
      closeDialog();
      if (!editing) {
        opener.current = null;
        previousMeal.current = undefined;
      }
      return;
    }
    const dismiss = () => {
      const search = new URLSearchParams(location.search);
      for (const key of ["meal", "ingredient", "previewName", "ingredientName"]) search.delete(key);
      navigate(
        { pathname: location.pathname, search: search.toString() },
        { replace: true, state: location.state },
      );
    };
    if (catalogItemRemoved) {
      dismiss();
      return;
    }
    if (!opener.current?.isConnected)
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusMealId = previousMeal.current;
    openDialog({
      title: <PreviewTitle mealId={mealId} ingredientId={ingredientId} />,
      wide: true,
      scrollBody: true,
      fixedHeight: true,
      restoreScroll: true,
      onDismissRequest: dismiss,
      returnFocus: opener.current,
      // Edit buttons only navigate: the sheet closes once the address is the
      // editor's, so a refused navigation keeps it, with what was typed in it.
      content: () =>
        mealId ? (
          <>
            {ingredientId && (
              <Button
                variant="link"
                className="mb-md h-auto shrink-0 self-start whitespace-normal"
                onClick={() => {
                  if (location.state?.previewParent) navigate(-1);
                  else {
                    const search = new URLSearchParams(location.search);
                    search.delete("meal");
                    search.delete("previewName");
                    navigate(
                      { pathname: location.pathname, search: search.toString() },
                      { replace: true, state: location.state },
                    );
                  }
                }}
              >
                <ArrowLeft aria-hidden="true" className="mr-xs size-4 shrink-0" />
                {t("preview.back_to_meals")}
              </Button>
            )}
            <MealDetailsContent
              id={mealId}
              onEdit={({ currentTarget }) => openEditor(`/meals/${mealId}/edit`, currentTarget)}
            />
          </>
        ) : menuId ? (
          <IngredientMenuMeals
            menuId={menuId}
            ingredientId={ingredientId!}
            focusMealId={focusMealId}
            onEdit={({ currentTarget }) =>
              openEditor(`/ingredients/${ingredientId}/edit`, currentTarget)
            }
          />
        ) : (
          <IngredientUsage
            ingredientId={ingredientId!}
            focusMealId={focusMealId}
            onEdit={({ currentTarget }) =>
              openEditor(`/ingredients/${ingredientId}/edit`, currentTarget)
            }
          />
        ),
    });
    previousMeal.current = mealId;
  }, [
    editing,
    catalogItemRemoved,
    mealId,
    ingredientId,
    menuId,
    location,
    navigate,
    openEditor,
    openDialog,
    closeDialog,
    t,
  ]);
  useEffect(() => () => closeDialog(), [closeDialog]);
  return null;
}

/** The dialog's heading, kept current while the dialog stays open. */
function PreviewTitle({ mealId, ingredientId }: { mealId?: string; ingredientId?: string }) {
  const { t, locale } = useI18n();
  const params = new URLSearchParams(useLocation().search);
  const { data: meal } = useMeal(mealId ?? "", { enabled: !!mealId });
  const { data: ingredients } = useIngredients({ enabled: false });
  if (mealId) return meal?.name ?? params.get("previewName") ?? t("preview.meal");
  const ingredient = ingredients?.find((entry) => entry.id === ingredientId);
  return (
    (ingredient && ingredientName(ingredient, locale)) ??
    params.get("ingredientName") ??
    params.get("previewName") ??
    t("shopping_list.ingredient")
  );
}
