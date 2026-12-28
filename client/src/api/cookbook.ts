import type { CookbookCopies, CookbookRecipe } from "@api/types";

import type { CookbookCopyPayload } from "../types";
import { json, request } from "./client";

export const cookbookApi = {
  list: (signal?: AbortSignal) => request<CookbookRecipe[]>("/cookbook", { signal }),
  copy: (payload: CookbookCopyPayload) =>
    request<CookbookCopies>("/cookbook/copies", json("POST", payload)),
};
