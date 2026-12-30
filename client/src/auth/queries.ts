import { useMutation, useQuery } from "@tanstack/react-query";

import { accountApi } from "../api";
import { queryKeys } from "../queryKeys";
import { signOut } from "./signOut";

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

export function useSignOut() {
  const { mutate, isPending, isSuccess, isError } = useMutation({ mutationFn: () => signOut() });
  return {
    leave: () => mutate(),
    // Stays pending after success, while the browser leaves for Auth0.
    signingOut: isPending || isSuccess,
    failed: isError,
  };
}
