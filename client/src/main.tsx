import React from "react";

import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/source-sans-3/wght.css";
import "./styles.css";

import { type AppState, Auth0Provider } from "@auth0/auth0-react";
import { QueryClientProvider } from "@tanstack/react-query";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import App from "./App";
import { ApiAuthBridge } from "./auth/ApiAuthBridge";
import { AuthCallbackRoute, SignedInRoute } from "./auth/AuthRoutes";
import { auth0Config, authCallbackPath } from "./auth/config";
import { safeReturnTo } from "./auth/returnTo";
import { SignInPage } from "./auth/SignInPage";
import { SignOutProvider } from "./auth/SignOutProvider";
import { DialogProvider } from "./components/dialog/DialogProvider";
import { fontsReady } from "./fontsReady";
import { queryClient } from "./queryClient";

const router = createBrowserRouter([
  { path: authCallbackPath, element: <AuthCallbackRoute /> },
  {
    element: <SignedInRoute />,
    children: [
      {
        path: "*",
        element: (
          <DialogProvider>
            <App />
          </DialogProvider>
        ),
      },
    ],
  },
]);

function restoreReturnTo(appState?: AppState) {
  void router.navigate(safeReturnTo(appState?.returnTo, window.location.origin), { replace: true });
}

void fontsReady().then(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      {window.isSecureContext ? (
        <Auth0Provider
          {...auth0Config}
          onRedirectCallback={restoreReturnTo}
          skipRedirectCallback={window.location.pathname !== authCallbackPath}
        >
          <SignOutProvider>
            <ApiAuthBridge>
              <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
              </QueryClientProvider>
            </ApiAuthBridge>
          </SignOutProvider>
        </Auth0Provider>
      ) : (
        <SignInPage state="insecure" />
      )}
    </React.StrictMode>,
  );
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
