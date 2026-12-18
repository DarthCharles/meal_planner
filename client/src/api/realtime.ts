import type { RealtimeTicket } from "@api/types";

import { request } from "./client";

export const realtimeApi = {
  issueTicket: (signal: AbortSignal) =>
    request<RealtimeTicket>("/realtime/tickets", { method: "POST", cache: "no-store", signal }),
};
