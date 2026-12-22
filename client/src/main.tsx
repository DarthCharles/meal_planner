import React from "react";

import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/source-sans-3/wght.css";
import "./styles.css";

import { QueryClientProvider } from "@tanstack/react-query";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import App from "./App";
import { SignedInRoute } from "./auth/AuthRoutes";
import { DialogProvider } from "./components/dialog/DialogProvider";
import { fontsReady } from "./fontsReady";
import { queryClient } from "./queryClient";

const router = createBrowserRouter([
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

void fontsReady().then(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </React.StrictMode>,
  );
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
