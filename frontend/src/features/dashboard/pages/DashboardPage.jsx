import {
  Banknote,
  CircleDollarSign,
  Clock3,
  ReceiptText,
  RefreshCw,
  WalletCards,
} from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { StatCard } from "../../../components/common/StatCard";
import { ChartCard } from "../../../components/charts/ChartCard";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import { useDashboardSummary } from "../hooks/useDashboardSummary";

const dateTime = (value) =>
  new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export function DashboardPage() {
  const { data, refetch, isFetching, isLoading, error } = useDashboardSummary();
  const summary = data?.data;
  const charts = summary?.charts ?? {};
  const monthly = charts.monthly_revenue ?? [];
  const daily = charts.daily_revenue ?? [];
  const paymentMethods = charts.payment_methods ?? [];
  const popular = charts.popular_packages ?? [];
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <PageHeader
          title="Business overview"
          description="Today’s sales, cash position, and recent checkout activity."
        />
        <button
          className="btn-secondary mt-1 shrink-0"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={15} className={isFetching ? "animate-spin" : ""} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
      {isFetching && !isLoading && (
        <p className="mb-3 text-xs text-stone-500">
          Refreshing the latest business totals…
        </p>
      )}
      {error && (
        <div className="surface mb-4 border-red-900/50 p-4 text-sm text-red-300">
          {error.message}
        </div>
      )}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue today"
          value={summary?.total_sales_today}
          note="Completed receipts only"
          icon={CircleDollarSign}
        />
        <StatCard
          label="Completed orders"
          value={summary?.completed_orders ?? 0}
          money={false}
          note="Transactions today"
          icon={ReceiptText}
        />
        <StatCard
          label="Net cash today"
          value={summary?.cash_sales}
          note="Cash collected less change"
          icon={Banknote}
        />
        <StatCard
          label="Expenses today"
          value={summary?.total_expenses}
          note="Recorded cash and non-cash"
          icon={WalletCards}
        />
      </section>
      <section className="mt-4 grid gap-3 lg:grid-cols-[1.2fr_.8fr]">
        <article className="surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-cream">Store session</p>
              <p className="mt-1 text-xs text-stone-500">
                Your currently active cash drawer.
              </p>
            </div>
            <Clock3 className="text-gold" size={20} />
          </div>
          {summary?.active_shift ? (
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-800 pt-3 text-sm">
              <div>
                <p className="text-xs text-stone-500">Opened</p>
                <p className="mt-1 text-cream">
                  {dateTime(summary.active_shift.start_date_time)}
                </p>
              </div>
              <div>
                <p className="text-xs text-stone-500">Opening cash</p>
                <AmountDisplay
                  value={summary.active_shift.starting_cash}
                  className="mt-1 block font-medium text-gold"
                />
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-stone-900 px-3 py-3 text-sm text-stone-400">
              No store session is open for this cashier.
            </p>
          )}
        </article>
        <article className="surface p-4">
          <p className="text-sm font-medium text-cream">Today at a glance</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-stone-500">Non-cash collected</p>
              <AmountDisplay
                value={summary?.non_cash_sales}
                className="mt-1 block text-cream"
              />
            </div>
            <div>
              <p className="text-xs text-stone-500">Discounts given</p>
              <AmountDisplay
                value={summary?.discounts_today}
                className="mt-1 block text-cream"
              />
            </div>
            <div className="col-span-2 border-t border-stone-800 pt-3">
              <p className="text-xs text-stone-500">
                Net sales after today’s expenses
              </p>
              <AmountDisplay
                value={summary?.net_income}
                className="mt-1 block text-lg font-semibold text-emerald-300"
              />
            </div>
          </div>
        </article>
      </section>
      <section className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <ChartCard
          title="Revenue — last 6 months"
          series={[
            { name: "Revenue", data: monthly.map((item) => item.value) },
          ]}
          options={{
            stroke: { curve: "smooth", width: 3 },
            xaxis: { categories: monthly.map((item) => item.label) },
          }}
        />
        <ChartCard
          title="Payment mix today"
          type="donut"
          series={
            paymentMethods.length
              ? paymentMethods.map((item) => item.value)
              : [1]
          }
          options={{
            labels: paymentMethods.length
              ? paymentMethods.map((item) => item.name)
              : ["No payments yet"],
            legend: { labels: { colors: "#a8a29e" } },
          }}
        />
      </section>
      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Revenue — last 7 days"
          series={[{ name: "Revenue", data: daily.map((item) => item.value) }]}
          options={{ xaxis: { categories: daily.map((item) => item.label) } }}
        />
        <ChartCard
          title="Most selected packages"
          type="bar"
          series={[
            {
              name: "Orders",
              data: popular.length ? popular.map((item) => item.value) : [0],
            },
          ]}
          options={{
            xaxis: {
              categories: popular.length
                ? popular.map((item) => item.name)
                : ["No sales yet"],
            },
          }}
        />
      </section>
      <section className="surface mt-4 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-medium text-cream">Recent completed orders</h2>
            <p className="mt-1 text-xs text-stone-500">
              Newest receipts across the past six months.
            </p>
          </div>
          <ReceiptText className="text-gold" size={19} />
        </div>
        <div className="mt-3 divide-y divide-stone-800">
          {summary?.recent_orders?.length ? (
            summary.recent_orders.map((order) => (
              <div
                key={order.order_number}
                className="grid grid-cols-[1fr_auto] gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-cream">
                    {order.package_name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-stone-500">
                    {order.order_number} · {dateTime(order.created_at)}
                  </p>
                </div>
                <AmountDisplay
                  value={order.total_amount}
                  className="self-center font-medium text-gold"
                />
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-stone-500">
              No completed orders in the selected reporting window.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
