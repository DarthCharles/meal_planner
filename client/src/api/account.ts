import type { Me, SignOut } from "@api/types";

import { API_PATH, request, requestWithoutSession } from "./client";

export const accountApi = {
  deleteMe: () => request<void>("/me", { method: "DELETE" }),
  getMe: (signal?: AbortSignal) => request<Me>("/me", { signal }),
  /** The address that signs in and comes back. Open it as a page. */
  signInUrl: (returnTo: string, locale: string) =>
    `${API_PATH}/auth/sign_in?${new URLSearchParams({ return_to: returnTo, locale })}`,
  signOut: () => requestWithoutSession<SignOut>("/auth/session", { method: "DELETE" }),
};
