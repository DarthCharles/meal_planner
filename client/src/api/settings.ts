import type { Settings } from "@api/types";

import type { SettingsPayload } from "../types";
import { json, request } from "./client";

export const settingsApi = {
  getSettings: (signal?: AbortSignal) => request<Settings>("/settings", { signal }),
  updateSettings: (settings: SettingsPayload) =>
    request<Settings>("/settings", json("PATCH", settings)),
};
