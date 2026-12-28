import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Household, HouseholdMember, Me } from "@api/types";

import { accountApi, householdApi, isApiError, isSessionClosed, settingsApi } from "../../api";
import { queryKeys } from "../../queryKeys";
import type { InviteMemberPayload } from "../../types";

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: ({ signal }) => settingsApi.getSettings(signal),
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (defaultPeopleCount: number) =>
      settingsApi.updateSettings({ default_people_count: defaultPeopleCount }),
    onSuccess: async (settings) => {
      await client.cancelQueries({ queryKey: queryKeys.settings });
      if (isSessionClosed()) return;
      client.setQueryData(queryKeys.settings, settings);
      // The catalog quantities belong to the count used to fetch them.
      await client.resetQueries({ queryKey: queryKeys.cookbook, exact: true });
    },
  });
}

export function useHousehold() {
  return useQuery({
    queryKey: queryKeys.household,
    queryFn: ({ signal }) => householdApi.get(signal),
  });
}

export function useRenameHousehold() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: householdApi.rename,
    onSuccess: async (household) => {
      await client.cancelQueries({ queryKey: queryKeys.household });
      if (isSessionClosed()) return;
      client.setQueryData(queryKeys.household, household);
      client.setQueryData<Me>(
        queryKeys.me,
        (me) => me && { ...me, household: { ...me.household, name: household.name } },
      );
    },
  });
}

export function useInviteMember(showLink: (url: string, member: HouseholdMember) => void) {
  const client = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: async (payload: InviteMemberPayload) => {
      const { member, set_password_url } = await householdApi.invite(payload);
      // Only the dialog receives the ticket. React Query receives the membership.
      showLink(set_password_url, member);
      return member;
    },
    onSuccess: async (member) => {
      await client.cancelQueries({ queryKey: queryKeys.household });
      if (isSessionClosed()) return;
      client.setQueryData<Household>(
        queryKeys.household,
        (household) =>
          household && {
            ...household,
            members: household.members.some(({ id }) => id === member.id)
              ? household.members
              : [...household.members, member],
          },
      );
    },
  });
}

export function useRenewMemberLink(showLink: (url: string) => void) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.household });
  return useMutation({
    gcTime: 0,
    mutationFn: async (id: string) => {
      const { set_password_url } = await householdApi.newPasswordLink(id);
      showLink(set_password_url);
    },
    onSuccess: refresh,
    onError: (error) => {
      if (isApiError(error, "member_joined", "member_not_found")) return refresh();
    },
  });
}

export function useRemoveHouseholdMember() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.household });
  return useMutation({
    mutationFn: householdApi.remove,
    onSuccess: refresh,
    onError: (error) => {
      if (isApiError(error, "member_not_found")) return refresh();
    },
  });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: accountApi.deleteMe });
}
