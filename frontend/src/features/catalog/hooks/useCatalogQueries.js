import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { queryTimes } from "../../../lib/queryClient";

export const catalogKeys = {
  packages: ["catalog", "packages"],
  inventory: ["catalog", "inventory"],
  addOns: ["catalog", "add-ons"],
  paymentMethods: ["catalog", "payment-methods"],
  promos: ["catalog", "promos"],
};

export function useCatalogQuery(scope, path, params = { page_size: 100 }) {
  return useQuery({
    queryKey: ["catalog", scope, params],
    queryFn: () => api.get(path, { params }),
    ...queryTimes.catalog,
  });
}
