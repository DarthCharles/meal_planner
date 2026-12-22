import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Surface failures promptly; stale data refetches on focus/reconnection.
      retry: false,
    },
    // A save fails at once when offline. A paused one would send itself later,
    // after the user may have given it up.
    mutations: { retry: false, networkMode: "always" },
  },
});
