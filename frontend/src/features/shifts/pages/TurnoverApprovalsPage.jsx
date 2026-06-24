import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw, X } from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import { api } from "../../../lib/api";
import { queryTimes } from "../../../lib/queryClient";

export function TurnoverApprovalsPage() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["turnovers", "pending"],
    queryFn: () => api.get("/turnovers/pending"),
    ...queryTimes.financial,
  });
  const review = useMutation({
    mutationFn: ({ id, approved }) =>
      api.post(`/turnovers/${id}/review`, {
        approved,
        manager_remarks: approved
          ? "Approved from management queue."
          : "Rejected from management queue.",
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["turnovers", "pending"] });
      client.invalidateQueries({ queryKey: ["dashboard"] });
      client.invalidateQueries({ queryKey: ["shifts"] });
    },
  });
  const columns = [
    { key: "cashier_id", label: "Cashier" },
    {
      key: "expected_ending_cash",
      label: "Expected",
      render: (row) => <AmountDisplay value={row.expected_ending_cash} />,
    },
    {
      key: "actual_ending_cash",
      label: "Actual",
      render: (row) => <AmountDisplay value={row.actual_ending_cash} />,
    },
    { key: "difference_type", label: "Result", type: "status" },
    {
      key: "difference_amount",
      label: "Difference",
      render: (row) => <AmountDisplay value={row.difference_amount} />,
    },
    {
      key: "actions",
      label: "Review",
      render: (row) => (
        <div className="flex gap-2">
          <button
            className="rounded-lg bg-emerald-900/50 p-2 text-emerald-300"
            title="Approve"
            onClick={() => review.mutate({ id: row.id, approved: true })}
          >
            <Check size={16} />
          </button>
          <button
            className="rounded-lg bg-red-950 p-2 text-red-300"
            title="Reject"
            onClick={() => review.mutate({ id: row.id, approved: false })}
          >
            <X size={16} />
          </button>
        </div>
      ),
    },
  ];
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <PageHeader
          title="Turnover Approvals"
          description="Review the physical cash count before a closed store session becomes official."
        />
        <button
          className="btn-secondary mt-1 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw
            size={15}
            className={query.isFetching ? "animate-spin" : ""}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
      {query.isFetching && !query.isLoading && (
        <p className="mb-2 text-xs text-stone-500">
          Refreshing turnover queue…
        </p>
      )}
      <DataTable
        columns={columns}
        rows={query.data?.data ?? []}
        isLoading={query.isLoading}
      />
      {review.error && (
        <p className="mt-3 text-sm text-red-300">{review.error.message}</p>
      )}
    </>
  );
}
