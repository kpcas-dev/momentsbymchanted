import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { queryTimes } from "../../../lib/queryClient";

export const dashboardKeys = {
  summary: (dateRange = "current") => ["dashboard", "summary", dateRange],
};
export function useDashboardSummary(dateRange = "current") {
  return useQuery({
    queryKey: dashboardKeys.summary(dateRange),
    queryFn: () => api.get("/dashboard/summary"),
    ...queryTimes.financial,
  });
}
