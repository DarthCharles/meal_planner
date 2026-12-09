import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../../api";
import { queryKeys } from "../../queryKeys";

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: ({ signal }) => api.getSettings(signal),
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (defaultPeopleCount: number) =>
      api.updateSettings({ default_people_count: defaultPeopleCount }),
    onSuccess: (settings) => client.setQueryData(queryKeys.settings, settings),
  });
}
