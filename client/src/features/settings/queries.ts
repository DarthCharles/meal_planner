import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { settingsApi } from "../../api";
import { queryKeys } from "../../queryKeys";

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
    onSuccess: (settings) => client.setQueryData(queryKeys.settings, settings),
  });
}
