import type { Me } from "@api/types";

import { request } from "./client";

export const accountApi = {
  getMe: (signal?: AbortSignal) => request<Me>("/me", { signal }),
};
