import type { Me } from "@api/types";

import { request } from "./client";

export const accountApi = {
  deleteMe: () => request<void>("/me", { method: "DELETE" }),
  getMe: (signal?: AbortSignal) => request<Me>("/me", { signal }),
};
