import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { queryTimes } from "../../../lib/queryClient";

export const orderKeys = {
  all: ["orders"],
  list: (filters, page, pageSize) => [
    "orders",
    "list",
    { ...filters, page, pageSize },
  ],
  detail: (orderId) => ["orders", "detail", orderId],
};

export function useOrdersQuery({ filters, page, pageSize }) {
  return useQuery({
    queryKey: orderKeys.list(filters, page, pageSize),
    queryFn: () =>
      api.get("/orders", {
        params: {
          ...Object.fromEntries(
            Object.entries(filters).filter(([, value]) => value),
          ),
          page,
          page_size: pageSize,
        },
      }),
    placeholderData: keepPreviousData,
    ...queryTimes.financial,
  });
}
