import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Edit3, ImagePlus, Trash2 } from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { SearchInput } from "../../../components/common/SearchInput";
import { FormModal } from "../../../components/forms/FormModal";
import { ConfirmModal } from "../../../components/forms/ConfirmModal";
import { FormInput, FormSelect } from "../../../components/forms/FormFields";
import { resourceService } from "../../resources/services/resourceService";
import { api } from "../../../lib/api";
import { compressImage } from "../../../lib/imageUpload";
import { useCatalogQuery } from "../../catalog/hooks/useCatalogQueries";
import { usePersistedState } from "../../../hooks/usePersistedState";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";

const schema = z.object({
  name: z.string().min(2),
  type: z.enum(["cash", "e_wallet", "bank", "other"]),
  requires_reference_number: z.boolean(),
  requires_sender_account_name: z.boolean(),
  requires_sender_account_number: z.boolean(),
  logo_url: z.string().optional(),
  logo_path: z.string().optional(),
});
const defaults = {
  name: "",
  type: "cash",
  requires_reference_number: false,
  requires_sender_account_name: false,
  requires_sender_account_number: false,
  logo_url: "",
  logo_path: "",
};

export function PaymentMethodsPage() {
  const [record, setRecord] = useState(null);
  const [term, setTerm] = usePersistedState("payment-methods:search", "");
  const [removeRecord, setRemoveRecord] = useState(null);
  const client = useQueryClient();
  const debouncedTerm = useDebouncedValue(term);
  const query = useCatalogQuery("payment-methods", "/payment-methods");
  const refresh = () => {
    client.invalidateQueries({ queryKey: ["catalog", "payment-methods"] });
    client.invalidateQueries({ queryKey: ["pos", "payment-methods"] });
  };
  const create = useMutation({
    mutationFn: resourceService.create,
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const update = useMutation({
    mutationFn: resourceService.update,
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const remove = useMutation({
    mutationFn: resourceService.remove,
    onSuccess: () => {
      refresh();
      setRemoveRecord(null);
    },
  });
  const reorder = useMutation({
    mutationFn: async ({ item, neighbor }) => {
      const itemOrder = Number(item.display_order ?? 0);
      const neighborOrder = Number(neighbor.display_order ?? 0);
      await Promise.all([
        resourceService.update({
          resource: "payment-methods",
          id: item.id,
          values: { display_order: neighborOrder },
        }),
        resourceService.update({
          resource: "payment-methods",
          id: neighbor.id,
          values: { display_order: itemOrder },
        }),
      ]);
    },
    onSuccess: refresh,
  });
  const {
    register,
    reset,
    setValue,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const logoUrl = watch("logo_url");
  const upload = useMutation({
    mutationFn: async (file) => {
      const body = new FormData();
      body.append("file", await compressImage(file, "payment-method"));
      return api.post("/uploads/payment-method-logo", body, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: (result) => {
      setValue("logo_url", result.data.url);
      setValue("logo_path", result.data.path);
    },
  });
  const close = () => {
    setRecord(null);
    reset(defaults);
  };
  const edit = (item = null) => {
    setRecord(item ?? {});
    reset(item ? { ...defaults, ...item } : defaults);
  };
  const submit = (values) =>
    record?.id
      ? update.mutate({ resource: "payment-methods", id: record.id, values })
      : create.mutate({ resource: "payment-methods", values });
  const rows = [...(query.data?.data ?? [])]
    .filter((item) =>
      JSON.stringify(item).toLowerCase().includes(debouncedTerm.toLowerCase()),
    )
    .sort(
      (left, right) =>
        Number(left.display_order ?? 0) - Number(right.display_order ?? 0) ||
        left.name.localeCompare(right.name),
    );
  const columns = [
    {
      key: "logo_url",
      label: "",
      render: (row) =>
        row.logo_url ? (
          <img
            src={row.logo_url}
            alt=""
            className="size-7 rounded object-contain"
          />
        ) : (
          <span className="block size-7 rounded bg-stone-800" />
        ),
    },
    { key: "name", label: "Name" },
    { key: "type", label: "Type" },
    {
      key: "requires_sender_account_number",
      label: "Checkout details",
      render: (row) => {
        const fields = [
          row.requires_sender_account_number && "Account no.",
          row.requires_sender_account_name && "Sender name",
          row.requires_reference_number && "Reference",
        ].filter(Boolean);
        return fields.length ? (
          <span className="text-xs text-stone-300">{fields.join(", ")}</span>
        ) : (
          <span className="text-xs text-stone-500">No extra details</span>
        );
      },
    },
    {
      key: "display_order",
      label: "POS order",
      render: (row) => Number(row.display_order ?? 0) + 1,
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <span
          className={`rounded-full px-2 py-1 text-xs ${row.is_active ? "bg-emerald-950 text-emerald-300" : "bg-stone-800 text-stone-400"}`}
        >
          {row.is_active ? "Available" : "Hidden"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex gap-2">
          <button
            disabled={rows.indexOf(row) === 0 || reorder.isPending}
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 disabled:opacity-30"
            aria-label={`Move ${row.name} earlier`}
            onClick={() =>
              reorder.mutate({
                item: row,
                neighbor: rows[rows.indexOf(row) - 1],
              })
            }
          >
            <ArrowUp size={16} />
          </button>
          <button
            disabled={
              rows.indexOf(row) === rows.length - 1 || reorder.isPending
            }
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 disabled:opacity-30"
            aria-label={`Move ${row.name} later`}
            onClick={() =>
              reorder.mutate({
                item: row,
                neighbor: rows[rows.indexOf(row) + 1],
              })
            }
          >
            <ArrowDown size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800"
            onClick={() => edit(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800"
            onClick={() => setRemoveRecord(row)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];
  const error = create.error || update.error;
  return (
    <>
      <PageHeader
        title="Payment Methods"
        description="Configure accepted tender types, channel logos, and collection requirements."
        action="Add payment method"
        onAction={() => edit()}
      />
      <SearchInput value={term} onChange={setTerm} />
      <div className="mt-5">
        <DataTable columns={columns} rows={rows} isLoading={query.isLoading} />
      </div>
      <FormModal
        open={record !== null}
        onClose={close}
        title={record?.id ? "Edit payment method" : "Add payment method"}
      >
        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Method name"
              {...register("name")}
              error={errors.name?.message}
            />
            <FormSelect label="Type" {...register("type")}>
              <option value="cash">Cash</option>
              <option value="e_wallet">E-wallet</option>
              <option value="bank">Bank</option>
              <option value="other">Other</option>
            </FormSelect>
          </div>
          <div className="flex items-center gap-4 rounded-xl border border-dashed border-stone-700 p-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo preview"
                className="size-12 rounded-lg object-contain"
              />
            ) : (
              <div className="grid size-12 place-items-center rounded-lg bg-stone-800 text-stone-500">
                <ImagePlus size={18} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-cream">Channel logo</p>
              <p className="text-xs text-stone-500">
                A small icon makes payment choice faster at checkout.
              </p>
            </div>
            <label className="btn-secondary cursor-pointer px-3 py-2 text-xs">
              {upload.isPending ? "Uploading…" : "Upload"}
              <input
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) =>
                  event.target.files?.[0] &&
                  upload.mutate(event.target.files[0])
                }
              />
            </label>
            <input type="hidden" {...register("logo_url")} />
            <input type="hidden" {...register("logo_path")} />
          </div>
          {upload.error && (
            <p className="text-sm text-red-300">{upload.error.message}</p>
          )}
          <fieldset className="space-y-3 rounded-xl border border-stone-800 p-4">
            <legend className="px-1 text-sm text-cream">
              Required at checkout
            </legend>
            {[
              ["requires_sender_account_number", "Sender account"],
              ["requires_reference_number", "Reference number"],
              ["requires_sender_account_name", "Sender name"],
            ].map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between text-sm text-stone-300"
              >
                <span>{label}</span>
                <input
                  className="h-4 w-4 accent-wine"
                  type="checkbox"
                  {...register(field)}
                />
              </label>
            ))}
          </fieldset>
          {error && <p className="text-sm text-red-300">{error.message}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={
                create.isPending || update.isPending || upload.isPending
              }
            >
              {create.isPending || update.isPending ? "Saving…" : "Save method"}
            </button>
          </div>
        </form>
      </FormModal>
      <ConfirmModal
        open={Boolean(removeRecord)}
        onClose={() => setRemoveRecord(null)}
        onConfirm={() =>
          remove.mutate({ resource: "payment-methods", id: removeRecord.id })
        }
        title="Remove payment method"
        message="This method will no longer appear at checkout, but remains in database history."
        danger
      />
    </>
  );
}
