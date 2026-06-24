import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3, Layers3, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { SearchInput } from "../../../components/common/SearchInput";
import { FormModal } from "../../../components/forms/FormModal";
import { ConfirmModal } from "../../../components/forms/ConfirmModal";
import { FormInput, FormTextarea } from "../../../components/forms/FormFields";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import { resourceService } from "../../resources/services/resourceService";
import { api } from "../../../lib/api";
import { useCatalogQuery } from "../../catalog/hooks/useCatalogQueries";
import { usePersistedState } from "../../../hooks/usePersistedState";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";

const batchSchema = z.object({
  quantity_received: z.coerce
    .number()
    .positive("Enter a quantity greater than zero."),
  unit_cost: z.coerce.number().min(0),
  supplier: z.string().optional(),
  source_reference: z.string().optional(),
});
const schema = z.object({
  item_name: z.string().min(2),
  category: z.string().min(2),
  quantity: z.coerce.number().min(0),
  unit: z.string().min(1),
  low_stock_threshold: z.coerce.number().min(0),
  cost: z.coerce.number().min(0),
  supplier: z.string().optional(),
  notes: z.string().optional(),
});
export function InventoryPage() {
  const [term, setTerm] = usePersistedState("inventory:search", "");
  const [record, setRecord] = useState(null);
  const [removeRecord, setRemoveRecord] = useState(null);
  const [batchItem, setBatchItem] = useState(null);
  const client = useQueryClient();
  const debouncedTerm = useDebouncedValue(term);
  const query = useCatalogQuery("inventory", "/inventory");
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["catalog", "inventory"] });
  const batches = useQuery({
    queryKey: ["inventory-batches", batchItem?.id],
    queryFn: () => api.get(`/inventory/${batchItem.id}/batches`),
    enabled: Boolean(batchItem?.id),
  });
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
  const receiveBatch = useMutation({
    mutationFn: (values) =>
      api.post(`/inventory/${batchItem.id}/batches`, values),
    onSuccess: () => {
      refresh();
      client.invalidateQueries({
        queryKey: ["inventory-batches", batchItem?.id],
      });
      resetBatch({
        quantity_received: "",
        unit_cost: batchItem?.cost ?? "",
        supplier: batchItem?.supplier ?? "",
        source_reference: "",
      });
    },
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      unit: "pcs",
      quantity: 0,
      low_stock_threshold: 0,
      cost: 0,
    },
  });
  const {
    register: registerBatch,
    handleSubmit: handleBatchSubmit,
    reset: resetBatch,
    formState: { errors: batchErrors },
  } = useForm({ resolver: zodResolver(batchSchema) });
  const close = () => {
    setRecord(null);
    reset();
  };
  const edit = (item = null) => {
    setRecord(item ?? {});
    reset(
      item ?? { unit: "pcs", quantity: 0, low_stock_threshold: 0, cost: 0 },
    );
  };
  const submit = (values) =>
    record?.id
      ? update.mutate({ resource: "inventory", id: record.id, values })
      : create.mutate({ resource: "inventory", values });
  const rows = (query.data?.data ?? []).filter((item) =>
    JSON.stringify(item).toLowerCase().includes(debouncedTerm.toLowerCase()),
  );
  const columns = [
    { key: "item_name", label: "Item" },
    { key: "category", label: "Category" },
    {
      key: "quantity",
      label: "On hand",
      render: (row) => `${row.quantity} ${row.unit}`,
    },
    {
      key: "low_stock_threshold",
      label: "Reorder at",
      render: (row) => `${row.low_stock_threshold} ${row.unit}`,
    },
    {
      key: "cost",
      label: "Latest unit cost",
      render: (row) => <AmountDisplay value={row.cost} />,
    },
    { key: "supplier", label: "Supplier" },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex gap-2">
          <button
            className="rounded-lg p-2 text-gold hover:bg-stone-800"
            aria-label={`Receive stock for ${row.item_name}`}
            title="Receive stock batch"
            onClick={() => {
              setBatchItem(row);
              resetBatch({
                quantity_received: "",
                unit_cost: row.cost ?? "",
                supplier: row.supplier ?? "",
                source_reference: "",
              });
            }}
          >
            <Plus size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-800"
            onClick={() => edit(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            className="rounded-lg p-2 text-stone-400 hover:bg-red-950 hover:text-red-300"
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
        title="Inventory"
        description="Receive each delivery as its own costed batch so changing supplier prices stay traceable."
        action="Add item"
        onAction={() => edit()}
      />
      <SearchInput value={term} onChange={setTerm} />
      <div className="mt-5">
        <DataTable columns={columns} rows={rows} isLoading={query.isLoading} />
      </div>
      <FormModal
        open={record !== null}
        onClose={close}
        title={record?.id ? "Edit inventory item" : "Add inventory item"}
      >
        <form className="space-y-4" onSubmit={handleSubmit(submit)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Item name"
              {...register("item_name")}
              error={errors.item_name?.message}
            />
            <FormInput
              label="Category"
              placeholder="Paper, ink, props…"
              {...register("category")}
              error={errors.category?.message}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              label="Total pieces / quantity"
              type="number"
              step="0.01"
              {...register("quantity")}
              error={errors.quantity?.message}
            />
            <FormInput
              label="Unit"
              placeholder="pcs, rolls, packs"
              {...register("unit")}
              error={errors.unit?.message}
            />
            <FormInput
              label="Low-stock threshold"
              type="number"
              step="0.01"
              {...register("low_stock_threshold")}
              error={errors.low_stock_threshold?.message}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Cost per unit"
              type="number"
              step="0.01"
              {...register("cost")}
              error={errors.cost?.message}
            />
            <FormInput label="Supplier" {...register("supplier")} />
          </div>
          <FormTextarea label="Notes" {...register("notes")} />
          {error && <p className="text-sm text-red-300">{error.message}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={create.isPending || update.isPending}
            >
              {create.isPending || update.isPending ? "Saving…" : "Save item"}
            </button>
          </div>
        </form>
      </FormModal>
      <ConfirmModal
        open={Boolean(removeRecord)}
        onClose={() => setRemoveRecord(null)}
        onConfirm={() =>
          remove.mutate({ resource: "inventory", id: removeRecord.id })
        }
        title="Remove inventory item"
        message="The item will be hidden from operations and retained in the database audit history."
        danger
      />
      <FormModal
        open={Boolean(batchItem)}
        onClose={() => {
          setBatchItem(null);
          receiveBatch.reset();
        }}
        title={batchItem ? `Receive ${batchItem.item_name}` : "Receive stock"}
      >
        <form
          className="space-y-4"
          onSubmit={handleBatchSubmit((values) => receiveBatch.mutate(values))}
        >
          <div className="rounded-xl border border-gold/20 bg-gold/5 p-3 text-sm text-stone-300">
            <div className="flex items-center gap-2 font-medium text-gold">
              <Layers3 size={16} />
              New stock batch
            </div>
            <p className="mt-1 text-xs text-stone-400">
              This receipt keeps its own cost. Older stock is consumed first
              when packages are sold.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label={`Quantity (${batchItem?.unit ?? "pcs"})`}
              type="number"
              step="0.01"
              {...registerBatch("quantity_received")}
              error={batchErrors.quantity_received?.message}
            />
            <FormInput
              label="Unit cost"
              type="number"
              step="0.01"
              {...registerBatch("unit_cost")}
              error={batchErrors.unit_cost?.message}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput label="Supplier" {...registerBatch("supplier")} />
            <FormInput
              label="Order / receipt reference"
              placeholder="Shopee order number"
              {...registerBatch("source_reference")}
            />
          </div>
          <section className="rounded-xl border border-stone-800 p-3">
            <p className="mb-2 text-sm font-medium text-cream">
              Recent batches
            </p>
            {batches.isLoading ? (
              <p className="text-sm text-stone-500">Loading batches…</p>
            ) : (batches.data?.data ?? []).length ? (
              <div className="space-y-2">
                {batches.data.data.slice(0, 5).map((batch) => (
                  <div
                    key={batch.id}
                    className="grid grid-cols-[1fr_auto] gap-2 text-xs"
                  >
                    <span className="text-stone-300">
                      {batch.quantity_remaining} / {batch.quantity_received}{" "}
                      {batchItem?.unit}{" "}
                      <span className="text-stone-500">
                        {batch.supplier || "—"}
                      </span>
                    </span>
                    <AmountDisplay value={batch.unit_cost} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-stone-500">No recorded batches yet.</p>
            )}
          </section>
          {(receiveBatch.error || batches.error) && (
            <p className="text-sm text-red-300">
              {(receiveBatch.error || batches.error).message}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setBatchItem(null)}
            >
              Close
            </button>
            <button className="btn-primary" disabled={receiveBatch.isPending}>
              {receiveBatch.isPending ? "Receiving…" : "Receive stock"}
            </button>
          </div>
        </form>
      </FormModal>
    </>
  );
}
