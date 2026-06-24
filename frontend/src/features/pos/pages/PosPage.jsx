import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Camera,
  CreditCard,
  Minus,
  Package,
  Plus,
  ReceiptText,
  Store,
  Tag,
} from "lucide-react";
import { FormInput, FormTextarea } from "../../../components/forms/FormFields";
import { FormModal } from "../../../components/forms/FormModal";
import {
  AmountDisplay,
  amount,
} from "../../../components/common/AmountDisplay";
import { api } from "../../../lib/api";
import { compressPaymentProof } from "../../../lib/imageUpload";
import { queryTimes } from "../../../lib/queryClient";

const paymentSchema = z.object({
  payment_method_id: z.string().min(1, "Choose a payment method"),
  amount: z.coerce.number().positive("Enter an amount"),
  sender_account_number: z.string().optional(),
  proof_of_payment_url: z.string().optional(),
  proof_of_payment_path: z.string().optional(),
});
const schema = z.object({
  package_id: z.string().min(1, "Choose a package"),
  total_amount: z.coerce.number().positive(),
  payments: z.array(paymentSchema).min(1),
});
const openStoreSchema = z.object({
  starting_cash: z.coerce.number().min(0, "Enter the cash in the cabinet"),
  opening_remarks: z.string().max(500).optional(),
});
const emptyPayment = () => ({
  payment_method_id: "",
  amount: "",
  sender_account_number: "",
  proof_of_payment_url: "",
  proof_of_payment_path: "",
});
const tenderValues = [1, 5, 10, 20, 50, 100, 200, 500, 1000];

export function PosPage() {
  const queryClient = useQueryClient();
  const [closeOpen, setCloseOpen] = useState(false);
  const [openStoreOpen, setOpenStoreOpen] = useState(false);
  const [actualCash, setActualCash] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [addOnQuantities, setAddOnQuantities] = useState({});
  const [completedOrder, setCompletedOrder] = useState(null);
  const [paymentError, setPaymentError] = useState("");
  const [currentTime, setCurrentTime] = useState(Date.now());
  const shiftQuery = useQuery({
    queryKey: ["shifts", "current"],
    queryFn: () => api.get("/shifts/current"),
    ...queryTimes.financial,
  });
  const isOpen = Boolean(shiftQuery.data?.data?.id);
  const summaryQuery = useQuery({
    queryKey: ["shifts", "current", "summary"],
    queryFn: () => api.get("/shifts/current/summary"),
    enabled: isOpen,
    ...queryTimes.financial,
  });
  const packagesQuery = useQuery({
    queryKey: ["pos", "packages"],
    queryFn: () => api.get("/packages/pos-ready"),
    ...queryTimes.catalog,
  });
  const paymentMethodsQuery = useQuery({
    queryKey: ["pos", "payment-methods"],
    queryFn: () => api.get("/payment-methods", { params: { page_size: 100 } }),
    ...queryTimes.catalog,
  });
  const addOnsQuery = useQuery({
    queryKey: ["pos", "add-ons"],
    queryFn: () => api.get("/addons", { params: { page_size: 100 } }),
    ...queryTimes.catalog,
  });
  const {
    control,
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { payments: [emptyPayment()] },
  });
  const openStoreForm = useForm({
    resolver: zodResolver(openStoreSchema),
    defaultValues: { starting_cash: "", opening_remarks: "" },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "payments",
  });
  const selectedPackageId = watch("package_id");
  const payments = watch("payments") ?? [];
  const total = Number(watch("total_amount") || 0);
  const byDisplayOrder = (left, right) =>
    Number(left.display_order ?? 0) - Number(right.display_order ?? 0) ||
    left.name.localeCompare(right.name);
  const packages = (
    packagesQuery.data?.data?.filter((item) => item.is_active !== false) ?? []
  ).sort(byDisplayOrder);
  const paymentMethods = (
    paymentMethodsQuery.data?.data?.filter(
      (item) => item.is_active !== false,
    ) ?? []
  ).sort(byDisplayOrder);
  const addOns =
    addOnsQuery.data?.data?.filter((item) => item.is_active !== false) ?? [];
  const selectedPackage = useMemo(
    () => packages.find((item) => item.id === selectedPackageId),
    [packages, selectedPackageId],
  );
  const addonPrice = (item) =>
    item.pricing_type === "package_percentage"
      ? Math.round(
          (Number(selectedPackage?.price ?? 0) *
            Number(item.package_price_percentage ?? 0)) /
            Number(item.round_to_nearest ?? 1),
        ) * Number(item.round_to_nearest ?? 1)
      : Number(item.price || 0);
  const addOnLines = addOns
    .filter((item) => addOnQuantities[item.id])
    .map((item) => ({
      ...item,
      quantity: addOnQuantities[item.id],
      unitPrice: addonPrice(item),
    }));
  const preDiscountTotal =
    Number(selectedPackage?.price ?? 0) +
    addOnLines.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const selectedMethods = payments.map((payment) =>
    paymentMethods.find((method) => method.id === payment?.payment_method_id),
  );
  const received = payments.reduce(
    (sum, payment) => sum + Number(payment?.amount || 0),
    0,
  );
  const cashReceived = payments.reduce(
    (sum, payment, index) =>
      sum +
      (selectedMethods[index]?.type === "cash"
        ? Number(payment?.amount || 0)
        : 0),
    0,
  );
  const change =
    received > total && cashReceived >= received - total ? received - total : 0;
  const balance = Math.max(0, total - received);
  const shiftStartedAt = shiftQuery.data?.data?.start_date_time;
  const elapsedMinutes = shiftStartedAt
    ? Math.max(
        0,
        Math.floor((currentTime - new Date(shiftStartedAt).getTime()) / 60000),
      )
    : 0;
  const openDuration = `${Math.floor(elapsedMinutes / 60)}h ${elapsedMinutes % 60}m`;

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!completedOrder) return undefined;
    const timer = window.setTimeout(() => setCompletedOrder(null), 3000);
    return () => window.clearTimeout(timer);
  }, [completedOrder]);

  useEffect(() => {
    if (selectedPackage?.price !== undefined) {
      setAppliedPromo(null);
      setPromoCode("");
      setValue("total_amount", preDiscountTotal);
    }
  }, [selectedPackage, addOnQuantities, preDiscountTotal, setValue]);
  const promoMutation = useMutation({
    mutationFn: () =>
      api.post("/promos/validate", {
        code: promoCode,
        package_id: selectedPackageId,
        subtotal: preDiscountTotal,
        package_amount: Number(selectedPackage?.price ?? 0),
      }),
    onSuccess: (result) => {
      setAppliedPromo(result.data);
      setValue("total_amount", Number(result.data.final_amount));
    },
  });
  const uploadProof = useMutation({
    mutationFn: async ({ file, index }) => {
      const body = new FormData();
      body.append("file", await compressPaymentProof(file));
      const result = await api.post("/uploads/payment-proof", body, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return { index, ...result.data };
    },
    onSuccess: ({ index, url, path }) => {
      setValue(`payments.${index}.proof_of_payment_url`, url);
      setValue(`payments.${index}.proof_of_payment_path`, path);
    },
  });
  const closeMutation = useMutation({
    mutationFn: () =>
      api.post(`/shifts/${shiftQuery.data.data.id}/close`, {
        actual_ending_cash: Number(actualCash),
        cashier_remarks: "Submitted from POS",
      }),
    onSuccess: () => {
      setCloseOpen(false);
      shiftQuery.refetch();
      summaryQuery.refetch();
    },
  });
  const openStoreMutation = useMutation({
    mutationFn: (values) => api.post("/shifts/open", values),
    onSuccess: () => {
      setOpenStoreOpen(false);
      openStoreForm.reset();
      shiftQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["shifts", "current"] });
    },
  });
  const mutation = useMutation({
    mutationFn: (form) =>
      api.post("/pos/orders", {
        package_id: form.package_id,
        package_amount: Number(selectedPackage?.price ?? 0),
        subtotal: preDiscountTotal,
        total_amount: form.total_amount,
        promo_code: appliedPromo?.code ?? null,
        add_on_items: addOnLines.map(({ id, quantity }) => ({
          addon_id: id,
          quantity,
        })),
        payments: form.payments.map((payment) => {
          const method = paymentMethods.find(
            (candidate) => candidate.id === payment.payment_method_id,
          );
          return {
            payment_method_id: payment.payment_method_id,
            payment_method_type: method?.type,
            amount: payment.amount,
            sender_account_number:
              method?.type === "cash" ? null : payment.sender_account_number,
            proof_of_payment_url:
              method?.type === "cash" ? null : payment.proof_of_payment_url,
            proof_of_payment_path:
              method?.type === "cash" ? null : payment.proof_of_payment_path,
            payment_provider: method?.name ?? null,
          };
        }),
      }),
    onSuccess: (result) => {
      setCompletedOrder(result.data.order_number);
      reset({ package_id: "", total_amount: "", payments: [emptyPayment()] });
      setAddOnQuantities({});
      setAppliedPromo(null);
      setPromoCode("");
      setPaymentError("");
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({
        queryKey: ["shifts", "current", "summary"],
      });
    },
  });
  const setPackage = (item) => {
    setCompletedOrder(null);
    setAddOnQuantities({});
    setValue("package_id", item.id);
    setValue("total_amount", Number(item.price));
  };
  const setQuantity = (id, value) =>
    setAddOnQuantities((current) => {
      const quantity = Math.max(0, (current[id] || 0) + value);
      return quantity
        ? { ...current, [id]: quantity }
        : Object.fromEntries(
            Object.entries(current).filter(([key]) => key !== id),
          );
    });
  const submitOrder = (values) => {
    const incompletePayment = values.payments.find((payment) => {
      const method = paymentMethods.find(
        (item) => item.id === payment.payment_method_id,
      );
      return method?.type !== "cash" && !payment.sender_account_number?.trim();
    });
    if (incompletePayment) {
      setPaymentError(
        "Fill in the sender account before completing a non-cash payment.",
      );
      return;
    }
    setPaymentError("");
    mutation.mutate(values);
  };

  return (
    <>
      {completedOrder && (
        <div
          role="status"
          className="fixed inset-x-4 top-4 z-50 rounded-xl border border-emerald-800 bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-100 shadow-xl sm:left-auto sm:max-w-sm"
        >
          <span className="text-emerald-300">Transaction complete</span> —
          receipt {completedOrder}
        </div>
      )}
      <header className="mb-6 flex flex-col gap-3 border-b border-stone-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-gold">
            Cashier checkout
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cream sm:text-3xl">
            Point of Sale
          </h1>
          <p className="mt-1 text-xs text-stone-400 sm:text-sm">
            Tap a package, add extras, then collect payment.
          </p>
        </div>
        {isOpen && (
          <button
            className="btn-secondary border-amber-800 text-gold"
            onClick={() => {
              setActualCash(
                summaryQuery.data?.data?.expected_ending_cash ?? "",
              );
              setCloseOpen(true);
            }}
          >
            Close store · {openDuration}
          </button>
        )}
      </header>
      {!shiftQuery.isLoading && !isOpen && (
        <section className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-900/70 bg-amber-950/20 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <Store className="shrink-0 text-gold" />
            <div>
              <h2 className="font-medium text-cream">
                Open the store to start selling
              </h2>
              <p className="mt-1 text-sm text-stone-400">
                Set the opening cash balance before recording an order.
              </p>
            </div>
          </div>
          <button
            className="btn-primary"
            onClick={() => setOpenStoreOpen(true)}
          >
            Open store
          </button>
        </section>
      )}
      {isOpen && (
        <form
          onSubmit={handleSubmit(submitOrder)}
          className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]"
        >
          <main className="min-w-0">
            <section>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-cream">
                  Choose a package
                </h2>
                <span className="shrink-0 rounded-full bg-stone-900 px-2.5 py-1 text-xs text-stone-400">
                  {packages.length} available
                </span>
              </div>
              <input type="hidden" {...register("package_id")} />
              <div className="grid grid-cols-2 gap-2 sm:gap-3 2xl:grid-cols-3">
                {packages.map((item) => (
                  <button
                    type="button"
                    disabled={!isOpen}
                    key={item.id}
                    onClick={() => setPackage(item)}
                    className={`group overflow-hidden rounded-2xl border text-left transition focus:outline-none focus:ring-2 focus:ring-gold/50 ${selectedPackageId === item.id ? "border-gold bg-wine/20 ring-1 ring-gold/50" : "border-stone-800 bg-panel hover:border-stone-600"}`}
                  >
                    <div className="h-20 bg-stone-900 sm:h-24">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt=""
                          className="size-full object-cover transition group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="grid size-full place-items-center text-stone-600">
                          <Package size={30} />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-cream sm:text-base">
                          {item.name}
                        </span>
                        <AmountDisplay
                          value={item.price}
                          className="shrink-0 font-semibold text-gold"
                        />
                      </div>
                      {item.description && (
                        <p className="mt-1 line-clamp-1 text-xs leading-4 text-stone-400">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
              {errors.package_id && (
                <p className="mt-2 text-sm text-red-300">
                  {errors.package_id.message}
                </p>
              )}
            </section>
            {selectedPackage && (
              <section className="mt-8">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-cream">Extras</h2>
                  <p className="text-sm text-stone-500">
                    Add as many extra prints or add-ons as the customer needs.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {addOns.map((item) => {
                    const quantity = addOnQuantities[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${quantity ? "border-gold/60 bg-wine/15" : "border-stone-800 bg-panel/60"}`}
                      >
                        <div>
                          <p className="text-sm font-medium text-cream">
                            {item.name}
                          </p>
                          <AmountDisplay
                            value={addonPrice(item)}
                            className="text-xs text-gold"
                          />
                        </div>
                        <div className="flex items-center rounded-lg border border-stone-700">
                          <button
                            type="button"
                            aria-label={`Remove ${item.name}`}
                            disabled={!quantity}
                            onClick={() => setQuantity(item.id, -1)}
                            className="p-2 text-stone-300 disabled:opacity-30"
                          >
                            <Minus size={16} />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold text-cream">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add ${item.name}`}
                            onClick={() => setQuantity(item.id, 1)}
                            className="p-2 text-gold"
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </main>
          <aside className="surface h-fit xl:sticky xl:top-6">
            <div className="border-b border-stone-800 p-5">
              <div className="flex items-center gap-2">
                <ReceiptText className="text-gold" size={20} />
                <h2 className="font-semibold text-cream">Current order</h2>
              </div>
              <p className="mt-3 text-sm text-stone-500">
                {selectedPackage
                  ? "Review the order and collect payment."
                  : "Choose a package to begin."}
              </p>
            </div>
            <div className="space-y-4 p-5">
              <div className="space-y-2 text-sm">
                {selectedPackage ? (
                  <div className="flex gap-3 text-cream">
                    {selectedPackage.image_url && (
                      <img
                        src={selectedPackage.image_url}
                        alt=""
                        className="size-12 rounded-lg object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-3">
                        <span className="font-medium">
                          {selectedPackage.name}
                        </span>
                        <AmountDisplay value={selectedPackage.price} />
                      </div>
                      {selectedPackage.description && (
                        <p className="mt-1 text-xs leading-4 text-stone-400">
                          {selectedPackage.description}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-stone-500">No package selected</p>
                )}
                {addOnLines.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-4 text-stone-400"
                  >
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <AmountDisplay value={item.unitPrice * item.quantity} />
                  </div>
                ))}
              </div>
              <div className="border-y border-stone-800 py-4">
                <div className="flex items-center gap-2">
                  <input
                    className="input min-w-0 py-2"
                    disabled={!selectedPackage}
                    value={promoCode}
                    onChange={(event) => {
                      setPromoCode(event.target.value.toUpperCase());
                      setAppliedPromo(null);
                    }}
                    placeholder="Promo code"
                  />
                  <button
                    type="button"
                    className="btn-secondary shrink-0 px-3 py-2"
                    disabled={!promoCode || promoMutation.isPending}
                    onClick={() => promoMutation.mutate()}
                  >
                    <Tag size={15} />
                    {promoMutation.isPending ? "…" : "Apply"}
                  </button>
                </div>
                {promoMutation.error && (
                  <p className="mt-2 text-xs text-red-300">
                    {promoMutation.error.message}
                  </p>
                )}
                {appliedPromo && (
                  <p className="mt-2 text-xs text-emerald-300">
                    {appliedPromo.code} applied — saved{" "}
                    {amount(appliedPromo.discount_amount)}
                  </p>
                )}
              </div>
              <div className="flex items-end justify-between">
                <span className="text-sm text-stone-400">Total</span>
                <AmountDisplay
                  value={total}
                  className="text-2xl font-semibold text-gold"
                />
              </div>
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium text-cream">Payment</h3>
                    <p className="text-xs text-stone-500">
                      Split payment is supported.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs font-medium text-gold"
                    onClick={() => append(emptyPayment())}
                  >
                    + Split
                  </button>
                </div>
                {fields.map((field, index) => {
                  const method = selectedMethods[index];
                  return (
                    <div key={field.id} className="rounded-xl bg-black/20 p-3">
                      <div className="grid grid-cols-4 gap-1.5">
                        {paymentMethods.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            disabled={!isOpen}
                            onClick={() =>
                              setValue(
                                `payments.${index}.payment_method_id`,
                                item.id,
                              )
                            }
                            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-1.5 text-[11px] ${payments[index]?.payment_method_id === item.id ? "border-gold bg-wine/30 text-cream" : "border-stone-800 text-stone-400"}`}
                          >
                            {item.logo_url && (
                              <img
                                src={item.logo_url}
                                alt=""
                                className="size-4 shrink-0 rounded object-contain"
                              />
                            )}
                            <span className="truncate">{item.name}</span>
                          </button>
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <div className="block min-w-0 flex-1 text-sm font-semibold text-gold">
                          <span className="mb-2 flex items-center justify-between gap-1.5">
                            <label
                              htmlFor={`payment-amount-${index}`}
                              className="flex items-center gap-1.5"
                            >
                              <Banknote size={16} />
                              Amount paid
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setValue(`payments.${index}.amount`, "", {
                                  shouldValidate: true,
                                })
                              }
                              className="text-xs font-medium text-stone-400 hover:text-cream"
                            >
                              Clear
                            </button>
                          </span>
                          <input
                            id={`payment-amount-${index}`}
                            className="input border-gold/70 bg-black/60 py-4 text-xl font-semibold text-cream placeholder:text-stone-600 focus:border-gold focus:ring-gold/30"
                            disabled={!isOpen}
                            type="number"
                            min="0.01"
                            step="0.01"
                            placeholder="0.00"
                            {...register(`payments.${index}.amount`)}
                          />
                          {errors.payments?.[index]?.amount && (
                            <span className="mt-1 block text-xs font-normal text-red-300">
                              {errors.payments[index].amount.message}
                            </span>
                          )}
                        </div>
                        {fields.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove payment"
                            className="mt-8 rounded-lg p-2 text-stone-400 hover:bg-red-950 hover:text-red-300"
                            onClick={() => remove(index)}
                          >
                            <Minus size={17} />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-5 gap-1">
                        {tenderValues.map((value) => (
                          <button
                            key={value}
                            type="button"
                            disabled={!isOpen}
                            onClick={() =>
                              setValue(
                                `payments.${index}.amount`,
                                Number(payments[index]?.amount || 0) + value,
                                {
                                  shouldValidate: true,
                                },
                              )
                            }
                            className="rounded-md border border-stone-800 bg-stone-900 px-1 py-1.5 text-[10px] text-stone-300 hover:border-gold hover:text-gold"
                          >
                            ₱{value >= 1000 ? "1k" : value}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={!isOpen || !total}
                          onClick={() =>
                            setValue(
                              `payments.${index}.amount`,
                              balance || total,
                              {
                                shouldValidate: true,
                              },
                            )
                          }
                          className="rounded-md border border-emerald-800 bg-emerald-950/40 px-1 py-1.5 text-[10px] font-semibold text-emerald-200 hover:border-emerald-500 hover:text-emerald-100"
                        >
                          Exact
                        </button>
                      </div>
                      {method?.type !== "cash" && method && (
                        <div className="mt-3 space-y-3">
                          <FormInput
                            label="Sender account *"
                            required
                            disabled={!isOpen}
                            {...register(
                              `payments.${index}.sender_account_number`,
                            )}
                          />
                          <div className="block text-xs text-stone-400">
                            <span>
                              Payment proof <em>(optional)</em>
                            </span>
                            <span className="mt-1 flex gap-2">
                              <label className="btn-secondary cursor-pointer px-3 py-2 text-xs">
                                Choose file
                                <input
                                  className="sr-only"
                                  disabled={!isOpen || uploadProof.isPending}
                                  type="file"
                                  accept="image/png,image/jpeg"
                                  onChange={(event) =>
                                    event.target.files?.[0] &&
                                    uploadProof.mutate({
                                      file: event.target.files[0],
                                      index,
                                    })
                                  }
                                />
                              </label>
                              <label className="btn-secondary cursor-pointer px-3 py-2 text-xs">
                                <Camera size={15} />
                                Use camera
                                <input
                                  className="sr-only"
                                  disabled={!isOpen || uploadProof.isPending}
                                  type="file"
                                  accept="image/png,image/jpeg"
                                  capture="environment"
                                  onChange={(event) =>
                                    event.target.files?.[0] &&
                                    uploadProof.mutate({
                                      file: event.target.files[0],
                                      index,
                                    })
                                  }
                                />
                              </label>
                            </span>
                            <input
                              type="hidden"
                              {...register(
                                `payments.${index}.proof_of_payment_url`,
                              )}
                            />
                            <input
                              type="hidden"
                              {...register(
                                `payments.${index}.proof_of_payment_path`,
                              )}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
              {received > 0 && (
                <div className="rounded-lg bg-black/25 p-3 text-sm">
                  <div className="flex justify-between text-stone-400">
                    <span>Received</span>
                    <AmountDisplay value={received} />
                  </div>
                  {change > 0 && (
                    <div className="mt-1 flex justify-between text-gold">
                      <span>Change</span>
                      <AmountDisplay value={change} />
                    </div>
                  )}
                </div>
              )}
              {paymentError && (
                <p className="text-sm text-red-300">{paymentError}</p>
              )}
              {mutation.error && (
                <p className="text-sm text-red-300">{mutation.error.message}</p>
              )}
              <button
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-300/60 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!isOpen || mutation.isPending || balance > 0}
              >
                <CreditCard size={17} />
                {mutation.isPending
                  ? "Processing…"
                  : balance > 0
                    ? `Collect ${amount(balance)} more`
                    : "Complete transaction"}
              </button>
            </div>
          </aside>
        </form>
      )}
      <FormModal
        open={openStoreOpen}
        onClose={() => setOpenStoreOpen(false)}
        title="Open Store"
      >
        <form
          onSubmit={openStoreForm.handleSubmit((values) =>
            openStoreMutation.mutate(values),
          )}
          className="space-y-4"
        >
          <div className="rounded-xl bg-black/25 p-4">
            <h2 className="font-medium text-cream">Cash cabinet opening</h2>
            <p className="mt-1 text-sm text-stone-400">
              Enter the exact cash currently in the cabinet. Only one store
              session can be open at a time.
            </p>
          </div>
          <FormInput
            label="Current cash in cabinet"
            type="number"
            min="0"
            step="0.01"
            {...openStoreForm.register("starting_cash")}
            error={openStoreForm.formState.errors.starting_cash?.message}
          />
          <FormTextarea
            label="Opening remarks"
            {...openStoreForm.register("opening_remarks")}
          />
          {openStoreMutation.error && (
            <p className="text-sm text-red-300">
              {openStoreMutation.error.message}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpenStoreOpen(false)}
            >
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={openStoreMutation.isPending}
            >
              {openStoreMutation.isPending ? "Opening…" : "Open store"}
            </button>
          </div>
        </form>
      </FormModal>
      <FormModal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close Store & Submit Turnover"
      >
        <div className="space-y-4">
          <p className="text-sm text-stone-400">
            Count the physical cash in the cabinet. The system will calculate
            the difference for manager approval.
          </p>
          <div className="rounded-xl bg-black/25 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-400">Opening cash</span>
              <AmountDisplay value={summaryQuery.data?.data?.starting_cash} />
            </div>
            <div className="mt-2 flex justify-between">
              <span className="text-stone-400">Cash sales</span>
              <AmountDisplay value={summaryQuery.data?.data?.cash_sales} />
            </div>
            <div className="mt-2 flex justify-between font-medium text-cream">
              <span>Expected cash</span>
              <AmountDisplay
                value={summaryQuery.data?.data?.expected_ending_cash}
              />
            </div>
            <div className="mt-4 border-t border-stone-800 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400">
                Payment-method collections
              </p>
              {(summaryQuery.data?.data?.payment_method_balances ?? []).map(
                (method) => (
                  <div
                    key={method.name}
                    className="mt-1 flex justify-between text-stone-300"
                  >
                    <span>{method.name}</span>
                    <AmountDisplay value={method.amount} />
                  </div>
                ),
              )}
              {!summaryQuery.data?.data?.payment_method_balances?.length && (
                <p className="text-xs text-stone-500">
                  No payments recorded for this shift.
                </p>
              )}
            </div>
          </div>
          <FormInput
            label="Actual cash counted"
            type="number"
            min="0"
            step="0.01"
            value={actualCash}
            onChange={(event) => setActualCash(event.target.value)}
          />
          {closeMutation.error && (
            <p className="text-sm text-red-300">
              {closeMutation.error.message}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              className="btn-secondary"
              onClick={() => setCloseOpen(false)}
            >
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={closeMutation.isPending || actualCash === ""}
              onClick={() => closeMutation.mutate()}
            >
              {closeMutation.isPending ? "Submitting…" : "Submit turnover"}
            </button>
          </div>
        </div>
      </FormModal>
    </>
  );
}
