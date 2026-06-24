import { useEffect, useState } from "react";
import { Edit3, Power, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from "../../../components/forms/FormFields";
import { FormModal } from "../../../components/forms/FormModal";
import { ConfirmModal } from "../../../components/forms/ConfirmModal";
import { api } from "../../../lib/api";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { useCatalogQuery } from "../../catalog/hooks/useCatalogQueries";

const schema = z
  .object({
    code: z
      .string()
      .min(3)
      .regex(/^[A-Za-z0-9_-]+$/),
    promo_name: z.string().min(3),
    description: z.string().optional(),
    discount_type: z.enum(["fixed", "percentage"]),
    discount_applies_to: z.enum(["package", "order"]),
    discount_value: z.coerce.number().positive(),
    discount_cap: z
      .union([z.literal(""), z.coerce.number().positive()])
      .optional(),
    start_date: z.string().min(1),
    end_date: z.string().min(1),
    usage_limit: z
      .union([z.literal(""), z.coerce.number().int().positive()])
      .optional(),
    minimum_order_amount: z
      .union([z.literal(""), z.coerce.number().min(0)])
      .optional(),
    is_active: z.boolean(),
  })
  .refine((value) => value.end_date >= value.start_date, {
    message: "End date must be on or after start date.",
    path: ["end_date"],
  });

const defaultValues = () => {
  const today = new Date().toISOString().slice(0, 10);
  return {
    code: "",
    promo_name: "",
    description: "",
    discount_type: "fixed",
    discount_applies_to: "package",
    discount_value: "",
    discount_cap: "",
    start_date: today,
    end_date: today,
    usage_limit: "",
    minimum_order_amount: "",
    is_active: true,
  };
};
const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium" }).format(
        new Date(`${value}T00:00:00`),
      )
    : "—";
const discountText = (row) =>
  row.discount_type === "percentage" ? (
    `${row.discount_value}%`
  ) : (
    <AmountDisplay value={row.discount_value} />
  );
const timeRemaining = (endDate, now) => {
  const remaining = new Date(`${endDate}T23:59:59+08:00`).getTime() - now;
  if (remaining <= 0) return "Expired";
  const hours = Math.floor(remaining / 3_600_000);
  return `Expires in ${Math.floor(hours / 24)}d ${hours % 24}h`;
};

export function PromoPage() {
  const [record, setRecord] = useState(null);
  const [selectedPackages, setSelectedPackages] = useState([]);
  const [removeRecord, setRemoveRecord] = useState(null);
  const [now, setNow] = useState(Date.now());
  const client = useQueryClient();
  const promos = useCatalogQuery("promos", "/promos");
  const packages = useCatalogQuery("packages", "/packages");
  const packageList = packages.data?.data ?? [];
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: defaultValues(),
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["catalog", "promos"] });
  const discountType = watch("discount_type");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const close = () => {
    setRecord(null);
    setSelectedPackages([]);
    reset(defaultValues());
  };
  const edit = (item = null) => {
    setRecord(item ?? {});
    setSelectedPackages(item?.applicable_package_ids ?? []);
    reset(
      item
        ? {
            ...defaultValues(),
            ...item,
            usage_limit: item.usage_limit ?? "",
            minimum_order_amount: item.minimum_order_amount ?? "",
            discount_cap: item.discount_cap ?? "",
            discount_applies_to: item.discount_applies_to ?? "package",
          }
        : defaultValues(),
    );
  };
  const save = useMutation({
    mutationFn: (values) => {
      const payload = {
        ...values,
        code: values.code.toUpperCase(),
        usage_limit: values.usage_limit || null,
        minimum_order_amount: values.minimum_order_amount || null,
        discount_cap:
          values.discount_type === "percentage" && values.discount_cap
            ? values.discount_cap
            : null,
        applicable_package_ids: selectedPackages,
      };
      return record?.id
        ? api.patch(`/promos/${record.id}`, payload)
        : api.post("/promos", payload);
    },
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const disable = useMutation({
    mutationFn: (item) =>
      api.patch(`/promos/${item.id}/status`, { is_active: !item.is_active }),
    onSuccess: (result, item) => {
      client.setQueryData(
        ["catalog", "promos", { page_size: 100 }],
        (current) =>
          current
            ? {
                ...current,
                data: current.data.map((promo) =>
                  promo.id === item.id ? { ...promo, ...result.data } : promo,
                ),
              }
            : current,
      );
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (item) => api.delete(`/promos/${item.id}`),
    onSuccess: () => {
      refresh();
      setRemoveRecord(null);
    },
  });
  const allSelected =
    packageList.length > 0 && selectedPackages.length === packageList.length;
  const packageNames = (ids) =>
    !ids?.length
      ? "All packages"
      : ids
          .map((id) => packageList.find((item) => item.id === id)?.name)
          .filter(Boolean)
          .join(", ") || `${ids.length} package${ids.length === 1 ? "" : "s"}`;
  const columns = [
    {
      key: "code",
      label: "Code",
      render: (row) => (
        <span className="font-medium text-gold">{row.code}</span>
      ),
    },
    {
      key: "promo_name",
      label: "Promo",
      render: (row) => (
        <div>
          <p>{row.promo_name}</p>
          {row.description && (
            <p className="mt-1 text-xs text-stone-500">{row.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "discount_value",
      label: "Discount",
      render: (row) => (
        <div>
          <Badge
            variant={row.discount_type === "percentage" ? "gold" : "default"}
          >
            {row.discount_type === "percentage" ? "Percent" : "Fixed"}
          </Badge>
          <p className="mt-1 font-medium text-cream">{discountText(row)}</p>
          {row.discount_cap && (
            <p className="text-xs text-stone-500">
              Cap <AmountDisplay value={row.discount_cap} />
            </p>
          )}
        </div>
      ),
    },
    {
      key: "validity",
      label: "Valid dates",
      render: (row) => (
        <span className="text-xs">
          {formatDate(row.start_date)}
          <br />
          to {formatDate(row.end_date)}
          <br />
          <span
            className={
              timeRemaining(row.end_date, now) === "Expired"
                ? "text-red-300"
                : "text-gold"
            }
          >
            {timeRemaining(row.end_date, now)}
          </span>
        </span>
      ),
    },
    {
      key: "scope",
      label: "Applies to",
      render: (row) => (
        <span className="text-xs">
          <b className="text-cream">
            {row.discount_applies_to === "order"
              ? "Package + extras"
              : "Package only"}
          </b>
          <br />
          {packageNames(row.applicable_package_ids)}
          <br />
          Min.{" "}
          {row.minimum_order_amount ? (
            <AmountDisplay value={row.minimum_order_amount} />
          ) : (
            "none"
          )}
        </span>
      ),
    },
    {
      key: "usage",
      label: "Usage",
      render: (row) =>
        `${row.used_count ?? 0}${row.usage_limit ? ` / ${row.usage_limit}` : " / unlimited"}`,
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <Badge variant={row.is_active ? "success" : "muted"}>
          {row.is_active ? "Active" : "Disabled"}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex gap-1">
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800"
            aria-label={`Edit ${row.code}`}
            onClick={() => edit(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800"
            aria-label={
              row.is_active ? `Disable ${row.code}` : `Enable ${row.code}`
            }
            onClick={() => disable.mutate(row)}
          >
            <Power size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-red-950 hover:text-red-300"
            aria-label={`Delete ${row.code}`}
            onClick={() => setRemoveRecord(row)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Promos & Discounts"
        description="Create, schedule, and control POS discounts in one place."
        action="Create promo"
        onAction={() => edit()}
      />
      <div className="hidden md:block">
        <DataTable
          columns={columns}
          rows={promos.data?.data ?? []}
          isLoading={promos.isLoading}
        />
      </div>
      <div className="space-y-2 md:hidden">
        {(promos.data?.data ?? []).map((promo) => (
          <article key={promo.id} className="surface p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gold">{promo.code}</span>
                  <Badge variant={promo.is_active ? "success" : "muted"}>
                    {promo.is_active ? "Active" : "Disabled"}
                  </Badge>
                </div>
                <p className="mt-1 font-medium text-cream">
                  {promo.promo_name}
                </p>
              </div>
              <div className="text-right">
                <Badge
                  variant={
                    promo.discount_type === "percentage" ? "gold" : "default"
                  }
                >
                  {promo.discount_type === "percentage" ? "PERCENT" : "FIXED"}
                </Badge>
                <p className="mt-1 font-semibold text-gold">
                  {discountText(promo)}
                </p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-stone-800 pt-2 text-xs text-stone-400">
              <span>
                Min.{" "}
                {promo.minimum_order_amount ? (
                  <AmountDisplay value={promo.minimum_order_amount} />
                ) : (
                  "none"
                )}
              </span>
              <span>
                {promo.discount_cap ? (
                  <>
                    Cap <AmountDisplay value={promo.discount_cap} />
                  </>
                ) : (
                  "No cap"
                )}
              </span>
              <span>
                {promo.discount_applies_to === "order"
                  ? "Package + extras"
                  : "Package only"}
              </span>
              <span
                className={
                  timeRemaining(promo.end_date, now) === "Expired"
                    ? "text-red-300"
                    : "text-gold"
                }
              >
                {timeRemaining(promo.end_date, now)}
              </span>
              <span>
                {promo.used_count ?? 0}
                {promo.usage_limit ? ` / ${promo.usage_limit}` : " uses"}
              </span>
            </div>
            <div className="mt-2 flex justify-end gap-1">
              <Button
                className="px-2 py-1"
                aria-label={`Edit ${promo.code}`}
                onClick={() => edit(promo)}
              >
                <Edit3 size={15} />
              </Button>
              <Button
                className="px-2 py-1"
                aria-label={
                  promo.is_active
                    ? `Disable ${promo.code}`
                    : `Enable ${promo.code}`
                }
                onClick={() => disable.mutate(promo)}
              >
                <Power size={15} />
              </Button>
              <Button
                className="px-2 py-1 text-red-300 hover:text-red-200"
                aria-label={`Delete ${promo.code}`}
                onClick={() => setRemoveRecord(promo)}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          </article>
        ))}
      </div>
      <FormModal
        open={record !== null}
        onClose={close}
        title={record?.id ? "Edit promo" : "Create promo"}
      >
        <form
          onSubmit={handleSubmit((values) => save.mutate(values))}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Promo code"
              {...register("code")}
              error={errors.code?.message}
            />
            <FormInput
              label="Promo name"
              {...register("promo_name")}
              error={errors.promo_name?.message}
            />
          </div>
          <FormTextarea label="Description" {...register("description")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect label="Discount type" {...register("discount_type")}>
              <option value="fixed">Fixed amount (₱)</option>
              <option value="percentage">Percentage (%)</option>
            </FormSelect>
            <FormInput
              label={
                discountType === "percentage"
                  ? "Percent off (%)"
                  : "Amount off (₱)"
              }
              type="number"
              step="0.01"
              {...register("discount_value")}
              error={errors.discount_value?.message}
            />
          </div>
          <FormSelect
            label="Discount applies to"
            {...register("discount_applies_to")}
          >
            <option value="package">
              Package only — extras keep their full price
            </option>
            <option value="order">
              Package + extras — discount the full order
            </option>
          </FormSelect>
          {discountType === "percentage" && (
            <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
              <p className="mb-2 text-sm font-medium text-gold">
                Percentage promotion
              </p>
              <FormInput
                label="Maximum discount cap (optional, ₱)"
                type="number"
                step="0.01"
                placeholder="Example: 300"
                {...register("discount_cap")}
                error={errors.discount_cap?.message}
              />
              <p className="mt-1 text-xs text-stone-500">
                A 20% promo with a ₱300 cap never discounts more than ₱300.
              </p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Starts"
              type="date"
              {...register("start_date")}
              error={errors.start_date?.message}
            />
            <FormInput
              label="Ends"
              type="date"
              {...register("end_date")}
              error={errors.end_date?.message}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Usage limit (optional)"
              type="number"
              {...register("usage_limit")}
            />
            <FormInput
              label="Minimum spend (optional, ₱)"
              type="number"
              step="0.01"
              {...register("minimum_order_amount")}
            />
          </div>
          <label className="flex items-center justify-between rounded-xl border border-stone-800 px-3 py-3 text-sm text-stone-200">
            <span>
              <b className="block text-cream">Available at checkout</b>
              <span className="text-xs text-stone-500">
                Disable it without losing its history.
              </span>
            </span>
            <input
              className="size-4 accent-wine"
              type="checkbox"
              {...register("is_active")}
            />
          </label>
          <section className="rounded-xl border border-stone-800 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm text-stone-300">
                Applicable packages{" "}
                <em className="text-stone-500">(none = all)</em>
              </span>
              <label className="flex shrink-0 items-center gap-2 text-xs text-gold">
                <input
                  className="accent-wine"
                  type="checkbox"
                  checked={allSelected}
                  onChange={() =>
                    setSelectedPackages(
                      allSelected ? [] : packageList.map((item) => item.id),
                    )
                  }
                />
                Select all
              </label>
            </div>
            <div className="grid max-h-40 gap-2 overflow-auto sm:grid-cols-2">
              {packageList.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg bg-black/20 px-3 py-2 text-sm text-stone-200"
                >
                  <input
                    className="accent-wine"
                    type="checkbox"
                    checked={selectedPackages.includes(item.id)}
                    onChange={() =>
                      setSelectedPackages(
                        selectedPackages.includes(item.id)
                          ? selectedPackages.filter((id) => id !== item.id)
                          : [...selectedPackages, item.id],
                      )
                    }
                  />
                  {item.name}
                </label>
              ))}
            </div>
          </section>
          {save.error && (
            <p className="text-sm text-red-300">{save.error.message}</p>
          )}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={close}>
              Cancel
            </button>
            <button className="btn-primary" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save promo"}
            </button>
          </div>
        </form>
      </FormModal>
      <ConfirmModal
        open={Boolean(removeRecord)}
        onClose={() => setRemoveRecord(null)}
        onConfirm={() => remove.mutate(removeRecord)}
        title="Delete promo"
        message="The promo will be removed from normal screens but kept for audit history."
        danger
      />
    </>
  );
}
