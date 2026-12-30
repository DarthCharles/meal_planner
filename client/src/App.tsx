import { useLayoutEffect, useRef } from "react";

import { Button } from "@darthcharles/greda";
import { Link, Route, Routes, useLocation } from "react-router";

import { AppHeader } from "./components/AppHeader";
import { CookbookPage } from "./features/cookbook/CookbookScreen";
import { IngredientsScreen } from "./features/ingredients/IngredientsScreen";
import { MealsScreen } from "./features/meals/MealsScreen";
import { MenuScreen } from "./features/menu/MenuScreen";
import { SavedMenusScreen } from "./features/menu/SavedMenusScreen";
import { ShoppingListScreen } from "./features/menu/ShoppingListScreen";
import { WeekScreen } from "./features/menu/WeekScreen";
import { EditorScreen } from "./features/navigation/EditorScreen";
import { PreviewController } from "./features/navigation/PreviewController";
import { editorBackground } from "./features/navigation/useWorkspaceNavigation";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { useI18n } from "./i18n";

function App() {
  const { t } = useI18n();
  const location = useLocation();
  const background = editorBackground(location);
  const previousEditor = useRef<{
    scrollY: number;
    opener: HTMLElement | null;
    originKey: string;
  }>();
  useLayoutEffect(() => {
    if (background) {
      if (!previousEditor.current)
        previousEditor.current = {
          scrollY: location.state?.scrollY ?? window.scrollY,
          originKey: background.key,
          opener: document.querySelector<HTMLElement>(
            `[data-editor-return="${location.state?.returnFocusKey}"]`,
          ),
        };
    } else if (previousEditor.current) {
      const { scrollY, opener, originKey } = previousEditor.current;
      previousEditor.current = undefined;
      window.scrollTo(0, location.key === originKey ? scrollY : 0);
      if (location.key === originKey && opener?.isConnected) opener.focus({ preventScroll: true });
      else if (location.pathname === "/meals")
        document.getElementById("meals-title")?.focus({ preventScroll: true });
    }
  }, [background, location]);
  return (
    // The onboarding takes the whole screen, also while the editor covers it.
    <div className="page-shell flex min-h-dvh flex-col pb-2xl has-[[data-onboarding]]:[&>header]:hidden has-[[data-onboarding]]:[&>main]:pt-md has-[[data-page-footer]:not([hidden]_*)]:pb-0 tablet:has-[[data-onboarding]]:[&>main]:pt-xl">
      <AppHeader />

      <main className="flex grow flex-col pt-sm">
        <div className="flex grow flex-col" hidden={!!background}>
          <Routes location={background ?? location}>
            <Route path="/" element={<MenuScreen />} />
            <Route path="/cookbook" element={<CookbookPage />} />
            <Route path="/meals" element={<MealsScreen />} />
            <Route path="/ingredients" element={<IngredientsScreen />} />
            <Route path="/menus/:menuId" element={<WeekScreen />} />
            <Route path="/menus/:menuId/shopping-list" element={<ShoppingListScreen />} />
            <Route path="/saved-menus" element={<SavedMenusScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="/meals/new" element={<EditorScreen key="new-meal" kind="meal" create />} />
            <Route
              path="/meals/:id/edit"
              element={<EditorScreen key={location.pathname} kind="meal" />}
            />
            <Route
              path="/ingredients/new"
              element={<EditorScreen key="new-ingredient" kind="ingredient" create />}
            />
            <Route
              path="/ingredients/:id/edit"
              element={<EditorScreen key={location.pathname} kind="ingredient" />}
            />
            <Route
              path="*"
              element={
                <section className="pb-xl">
                  <h2 className="mb-sm text-title">{t("app.not_found.title")}</h2>
                  <p className="mb-md text-sm text-muted-foreground">{t("app.not_found.help")}</p>
                  <Button asChild>
                    <Link to="/">{t("app.not_found.go_to_menu")}</Link>
                  </Button>
                </section>
              }
            />
          </Routes>
        </div>
        {background && (
          <Routes>
            <Route path="/meals/new" element={<EditorScreen key="new-meal" kind="meal" create />} />
            <Route
              path="/meals/:id/edit"
              element={<EditorScreen key={location.pathname} kind="meal" />}
            />
            <Route
              path="/ingredients/new"
              element={<EditorScreen key="new-ingredient" kind="ingredient" create />}
            />
            <Route
              path="/ingredients/:id/edit"
              element={<EditorScreen key={location.pathname} kind="ingredient" />}
            />
          </Routes>
        )}
      </main>

      <PreviewController />
    </div>
  );
}

export default App;
