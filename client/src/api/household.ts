import type { Household, HouseholdInvitation, PasswordLink } from "@api/types";

import type { HouseholdNamePayload, InviteMemberPayload } from "../types";
import { json, request } from "./client";

const memberPath = (id: string) => `/household/members/${encodeURIComponent(id)}`;

export const householdApi = {
  get: (signal?: AbortSignal) => request<Household>("/household", { signal }),
  rename: (payload: HouseholdNamePayload) =>
    request<Household>("/household", json("PATCH", payload)),
  invite: (payload: InviteMemberPayload) =>
    request<HouseholdInvitation>("/household/members", json("POST", payload)),
  newPasswordLink: (id: string) =>
    request<PasswordLink>(`${memberPath(id)}/set_password_link`, json("POST")),
  remove: (id: string) => request<void>(memberPath(id), { method: "DELETE" }),
};
