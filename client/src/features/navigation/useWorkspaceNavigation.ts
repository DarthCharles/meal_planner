import { useCallback } from "react";

import type { Location } from "react-router";
import { useLocation, useNavigate } from "react-router";

import type { MealTypeCode } from "@api/types";

const uuid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const editorPath = new RegExp(`^/(meals|ingredients)/(new|${uuid}/edit)$`);
const shoppingPath = new RegExp(`^/menus/(${uuid})/shopping-list$`);

/** An API ID (a UUID) read from a URL, or `undefined`. */
export function routeId(value: string | null | undefined) {
  return value && new RegExp(`^${uuid}$`).test(value) ? value : undefined;
}

export function shoppingListMenuId(pathname: string) {
  return pathname.match(shoppingPath)?.[1];
}

export function isEditorPath(pathname: string) {
  return editorPath.test(pathname);
}

export function editorBackground(location: Location): Location | undefined {
  const origin = location.state?.editorOrigin as Location | undefined;
  return isEditorPath(location.pathname) &&
    origin?.pathname?.startsWith("/") &&
    !isEditorPath(origin.pathname)
    ? origin
    : undefined;
}

export function useWorkspaceNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const openEditor = useCallback(
    /** `mealType` is the meal time a new recipe starts with. */
    (path: string, trigger: HTMLElement | null, mealType?: MealTypeCode) => {
      const opener = trigger ?? document.activeElement;
      if (opener instanceof HTMLElement) {
        document
          .querySelector(`[data-editor-return="${location.key}"]`)
          ?.removeAttribute("data-editor-return");
        opener.focus({ preventScroll: true });
        opener.setAttribute("data-editor-return", location.key);
      }
      navigate(path, {
        state: {
          editorOrigin: editorBackground(location) ?? location,
          scrollY: window.scrollY,
          returnFocusKey: location.key,
          mealType,
        },
      });
    },
    [location, navigate],
  );
  const finishEditor = useCallback(() => {
    if (editorBackground(location)) navigate(-1);
    else
      navigate(location.pathname.startsWith("/ingredients") ? "/ingredients" : "/meals", {
        replace: true,
      });
  }, [location, navigate]);
  const previewLink = useCallback(
    (values: { ingredient?: string; meal?: string; name?: string }) => {
      const params = new URLSearchParams(location.search);
      for (const key of ["ingredient", "meal", "previewName"]) params.delete(key);
      if (!values.ingredient) params.delete("ingredientName");
      if (values.ingredient) params.set("ingredient", values.ingredient);
      if (values.ingredient && !values.meal && values.name)
        params.set("ingredientName", values.name);
      if (values.meal) params.set("meal", values.meal);
      if (values.name) params.set("previewName", values.name);
      return {
        to: { pathname: location.pathname, search: params.toString() },
        state: { ...location.state, previewParent: location.key },
        preventScrollReset: true,
      };
    },
    [location],
  );
  const preview = useCallback(
    (values: Parameters<typeof previewLink>[0]) => {
      const { to, state, preventScrollReset } = previewLink(values);
      navigate(to, { state, preventScrollReset });
    },
    [navigate, previewLink],
  );
  return { openEditor, finishEditor, preview, previewLink };
}
