import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Image,
  ReceiptText,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import { Button } from "../../../components/ui/button";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { usePersistedState } from "../../../hooks/usePersistedState";
import { useCatalogQuery } from "../../catalog/hooks/useCatalogQueries";
import { useOrdersQuery } from "../hooks/useOrdersQuery";

const PAGE_SIZES = [10, 20, 50, 100];
const dateTime = (value) =>
  new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
const isoDate = (date) => date.toISOString().slice(0, 10);
const dateRangeFor = (preset) => {
  const now = new Date();
  const start = new Date(now);
  if (preset === "today")
    return { date_from: isoDate(now), date_to: isoDate(now) };
  if (preset === "yesterday") {
    start.setDate(start.getDate() - 1);
    return { date_from: isoDate(start), date_to: isoDate(start) };
  }
  if (preset === "week") start.setDate(start.getDate() - 6);
  if (preset === "month") start.setDate(1);
  if (preset === "threeMonths") start.setMonth(start.getMonth() - 3);
  return { date_from: isoDate(start), date_to: isoDate(now) };
};
function PaymentDetails({ order, onProof }) {
  const payments = order.payments ?? [];
  if (!payments.length) return "—";
  return (
    <div className="space-y-1.5">
      {payments.map((payment, index) => (
        <div
          key={`${payment.order_id}-${index}`}
          className="text-xs text-stone-300"
        >
          <p className="font-medium text-cream">
            {payment.payment_methods?.name ?? payment.payment_provider} ·{" "}
            <AmountDisplay value={payment.amount} className="text-gold" />
          </p>
          {(payment.reference_number ||
            payment.sender_account_name ||
            payment.sender_account_number ||
            payment.proof_of_payment_url) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-stone-500">
              {payment.reference_number && (
                <span>Ref: {payment.reference_number}</span>
              )}
              {payment.sender_account_name && (
                <span>{payment.sender_account_name}</span>
              )}
              {payment.sender_account_number && (
                <span>{payment.sender_account_number}</span>
              )}
              {payment.proof_of_payment_url && (
                <button
                  type="button"
                  onClick={() => onProof(payment.proof_of_payment_url)}
                  className="inline-flex items-center gap-1 text-gold hover:text-gold/80"
                >
                  <Image size={12} />
                  Proof
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function OrdersPage() {
  const [filters, setFilters] = usePersistedState("orders:filters", {
    date_from: "",
    date_to: "",
    package_id: "",
  });
  const [term, setTerm] = usePersistedState("orders:search", "");
  const [page, setPage] = usePersistedState("orders:page", 1);
  const [pageSize, setPageSize] = usePersistedState("orders:page-size", 10);
  const [proofUrl, setProofUrl] = useState("");
  const changeFilter = (key, value) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };
  const debouncedTerm = useDebouncedValue(term);
  const packages = useCatalogQuery("packages", "/packages");
  const orders = useOrdersQuery({ filters, page, pageSize });
  const rows = useMemo(
    () =>
      (orders.data?.data ?? [])
        .filter((order) =>
          JSON.stringify(order)
            .toLowerCase()
            .includes(debouncedTerm.toLowerCase()),
        )
        .sort(
          (left, right) =>
            new Date(right.created_at) - new Date(left.created_at),
        ),
    [orders.data, debouncedTerm],
  );
  const pagination = orders.data?.pagination;
  const totalPages = Math.max(
    1,
    pagination?.total_pages ??
      Math.ceil((pagination?.total_items ?? rows.length) / pageSize),
  );
  const shownRevenue = rows.reduce(
    (total, order) => total + Number(order.total_amount ?? 0),
    0,
  );
  const shownDiscount = rows.reduce(
    (total, order) => total + Number(order.discount_amount ?? 0),
    0,
  );
  const columns = [
    {
      key: "created_at",
      label: "Date / time",
      render: (row) => dateTime(row.created_at),
    },
    { key: "order_number", label: "Receipt #" },
    { key: "package_name", label: "Package" },
    {
      key: "add_ons",
      label: "Add-ons",
      render: (row) =>
        row.add_ons?.length
          ? row.add_ons
              .map((item) => `${item.description} ×${item.quantity}`)
              .join(", ")
          : "—",
    },
    {
      key: "payments",
      label: "Payment details",
      render: (row) => <PaymentDetails order={row} onProof={setProofUrl} />,
    },
    {
      key: "discount_amount",
      label: "Discount",
      render: (row) => <AmountDisplay value={row.discount_amount} />,
    },
    {
      key: "total_amount",
      label: "Total",
      render: (row) => <AmountDisplay value={row.total_amount} />,
    },
    {
      key: "change_amount",
      label: "Change",
      render: (row) => <AmountDisplay value={row.change_amount} />,
    },
    { key: "cashier_name", label: "Cashier" },
  ];
  return (
    <>
      <PageHeader
        title="Orders"
        description="Completed POS receipts, payments, and cashier activity."
      />
      {orders.isFetching && !orders.isLoading && (
        <p className="mb-2 flex items-center gap-1 text-xs text-stone-500">
          <RefreshCw size={12} className="animate-spin" /> Refreshing records
        </p>
      )}
      <section className="mb-3 grid grid-cols-3 gap-2">
        {[
          ["Revenue", shownRevenue, "text-gold"],
          ["Completed orders", rows.length, "text-emerald-300"],
          ["Discounts", shownDiscount, "text-stone-300"],
        ].map(([label, value, color]) => (
          <div key={label} className="surface min-w-0 px-3 py-2.5">
            <p className="truncate text-[11px] text-stone-500">{label}</p>
            {label === "Completed orders" ? (
              <p
                className={`mt-0.5 text-base font-semibold sm:text-lg ${color}`}
              >
                {value}
              </p>
            ) : (
              <AmountDisplay
                value={value}
                className={`mt-0.5 block truncate text-base font-semibold sm:text-lg ${color}`}
              />
            )}
          </div>
        ))}
      </section>
      <section className="surface mb-3 space-y-2 p-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 self-center text-xs text-stone-500">
            Quick range
          </span>
          {[
            ["today", "Today"],
            ["yesterday", "Yesterday"],
            ["week", "Last 7 days"],
            ["month", "This month"],
            ["threeMonths", "Last 3 months"],
          ].map(([value, label]) => (
            <Button
              key={value}
              type="button"
              className="shrink-0 px-3 py-1.5 text-xs"
              onClick={() => {
                setFilters({ ...filters, ...dateRangeFor(value) });
                setPage(1);
              }}
            >
              {label}
            </Button>
          ))}
          <button
            type="button"
            className="shrink-0 px-2 text-xs text-stone-400 hover:text-cream"
            onClick={() => {
              setFilters({ date_from: "", date_to: "", package_id: "" });
              setPage(1);
            }}
          >
            Clear
          </button>
          <Button
            type="button"
            variant="ghost"
            className="shrink-0 px-2 py-1.5 text-xs"
            onClick={() => orders.refetch()}
            disabled={orders.isFetching}
          >
            <RefreshCw
              size={13}
              className={orders.isFetching ? "animate-spin" : ""}
            />
            Refresh
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[8.5rem_8.5rem_11rem_minmax(12rem,1fr)] sm:items-end">
          <label className="text-xs text-stone-300">
            <span className="mb-1 block">From</span>
            <input
              className="input h-9 px-2 py-1 text-xs"
              type="date"
              aria-label="From date"
              value={filters.date_from}
              onChange={(event) =>
                changeFilter("date_from", event.target.value)
              }
            />
          </label>
          <label className="text-xs text-stone-300">
            <span className="mb-1 block">To</span>
            <input
              className="input h-9 px-2 py-1 text-xs"
              type="date"
              aria-label="To date"
              value={filters.date_to}
              onChange={(event) => changeFilter("date_to", event.target.value)}
            />
          </label>
          <label className="text-xs text-stone-300">
            <span className="mb-1 block">Package</span>
            <select
              className="input h-9 py-1 text-xs"
              aria-label="Package"
              value={filters.package_id}
              onChange={(event) =>
                changeFilter("package_id", event.target.value)
              }
            >
              <option value="">All packages</option>
              {(packages.data?.data ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 text-xs text-stone-300">
            <span className="mb-1 block">Search</span>
            <input
              className="input h-9 py-1 text-xs"
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setPage(1);
              }}
              placeholder="Receipt or cashier"
            />
          </label>
        </div>
      </section>
      <div className="hidden md:block">
        <DataTable columns={columns} rows={rows} isLoading={orders.isLoading} />
      </div>
      {!orders.isLoading && (
        <div className="space-y-2 md:hidden">
          {rows.length ? (
            rows.map((order) => (
              <article key={order.id} className="surface p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-cream">
                      {order.package_name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      {dateTime(order.created_at)} · {order.cashier_name}
                    </p>
                  </div>
                  <AmountDisplay
                    value={order.total_amount}
                    className="shrink-0 font-semibold text-gold"
                  />
                </div>
                <div className="mt-2 grid gap-1 border-t border-stone-800 pt-2 text-xs">
                  <p className="text-stone-400">{order.order_number}</p>
                  <div className="leading-tight">
                    <PaymentDetails order={order} onProof={setProofUrl} />
                  </div>
                  {order.add_ons?.length > 0 && (
                    <p className="text-stone-300">
                      <span className="text-stone-500">Extras:</span>{" "}
                      {order.add_ons
                        .map((item) => `${item.description} ×${item.quantity}`)
                        .join(", ")}
                    </p>
                  )}
                </div>
              </article>
            ))
          ) : (
            <div className="surface p-8 text-center text-stone-400">
              <ReceiptText className="mx-auto mb-2" />
              No orders match these filters.
            </div>
          )}
        </div>
      )}
      <nav className="mt-4 flex flex-nowrap items-center gap-2 rounded-xl border border-stone-800 bg-panel/70 px-2 py-2 text-sm">
        <div className="flex shrink-0 items-center gap-1.5 text-stone-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <label className="flex items-center gap-1 text-xs">
            <span className="hidden sm:inline">Show</span>
            <select
              className="input w-16 px-2 py-1 text-xs"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="ml-auto flex shrink-0 gap-1.5">
          <button
            className="btn-secondary px-2 py-2"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={16} />
            <span className="hidden sm:inline">Previous</span>
          </button>
          <button
            className="btn-secondary px-2 py-2"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </nav>
      {proofUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Payment proof"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close payment proof"
            onClick={() => setProofUrl("")}
          />
          <div className="relative z-10 max-h-[90vh] max-w-2xl overflow-auto rounded-2xl border border-stone-700 bg-panel p-3 shadow-2xl">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setProofUrl("")}
              >
                Close
              </button>
            </div>
            <img
              src={proofUrl}
              alt="Payment proof"
              className="max-h-[78vh] rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
