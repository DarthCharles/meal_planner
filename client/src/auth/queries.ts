import { useQuery } from "@tanstack/react-query";

import { accountApi } from "../api";
import { queryKeys } from "../queryKeys";

export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => accountApi.getMe(signal),
    networkMode: "always",
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
