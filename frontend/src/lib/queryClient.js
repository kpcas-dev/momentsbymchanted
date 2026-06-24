import { QueryClient } from "@tanstack/react-query";

export const queryTimes = {
  catalog: {
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnMount: false,
  },
  operational: { staleTime: 15_000, gcTime: 15 * 60_000, refetchOnMount: true },
  financial: { staleTime: 10_000, gcTime: 15 * 60_000, refetchOnMount: true },
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
    },
  },
});
