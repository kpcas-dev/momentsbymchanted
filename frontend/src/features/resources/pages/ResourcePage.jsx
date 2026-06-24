import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3, Trash2 } from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { DataTable } from "../../../components/common/DataTable";
import { SearchInput } from "../../../components/common/SearchInput";
import { FormModal } from "../../../components/forms/FormModal";
import { ConfirmModal } from "../../../components/forms/ConfirmModal";
import { FormInput, FormTextarea } from "../../../components/forms/FormFields";
import { ErrorState } from "../../../components/feedback/States";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import { resourceService } from "../services/resourceService";
import { queryTimes } from "../../../lib/queryClient";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { usePersistedState } from "../../../hooks/usePersistedState";
const schema = z.object({
  name: z.string().min(2, "Enter at least 2 characters"),
  description: z.string().optional(),
  price: z.union([z.literal(""), z.coerce.number().min(0)]).optional(),
});
export function ResourcePage({
  resource,
  title,
  description,
  fields = ["name"],
  createLabel = "Add record",
}) {
  const [term, setTerm] = usePersistedState(`resource:${resource}:search`, "");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const client = useQueryClient();
  const primaryField = fields[0] ?? "name";
  const debouncedTerm = useDebouncedValue(term);
  const isFinancial = ["bookings", "expenses", "bills", "reports"].includes(
    resource,
  );
  const query = useQuery({
    queryKey: ["resources", resource],
    queryFn: () => resourceService.list(resource),
    ...(isFinancial ? queryTimes.financial : queryTimes.catalog),
  });
  const refresh = () => {
    client.invalidateQueries({ queryKey: ["resources", resource] });
    if (isFinancial) {
      client.invalidateQueries({ queryKey: ["dashboard"] });
      client.invalidateQueries({ queryKey: ["reports"] });
      client.invalidateQueries({ queryKey: ["shifts"] });
    }
  };
  const create = useMutation({
    mutationFn: resourceService.create,
    onSuccess: () => {
      refresh();
      closeModal();
    },
  });
  const update = useMutation({
    mutationFn: resourceService.update,
    onSuccess: () => {
      refresh();
      closeModal();
    },
  });
  const remove = useMutation({
    mutationFn: resourceService.remove,
    onSuccess: () => {
      refresh();
      setDeleting(null);
    },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm({ resolver: zodResolver(schema) });
  const closeModal = () => {
    setModal(false);
    setEditing(null);
    reset();
  };
  const openEditor = (record = null) => {
    setEditing(record);
    reset(
      record
        ? {
            name: record[primaryField] ?? "",
            price: record.price ?? "",
            description: record.description ?? record.notes ?? "",
          }
        : { name: "", price: "", description: "" },
    );
    setModal(true);
  };
  const rows = (query.data?.data ?? []).filter((row) =>
    JSON.stringify(row).toLowerCase().includes(debouncedTerm.toLowerCase()),
  );
  const columns = useMemo(
    () =>
      fields
        .map((key) => ({
          key,
          label: key.replaceAll("_", " "),
          render:
            key.includes("amount") || key === "price"
              ? (row) => <AmountDisplay value={row[key]} />
              : undefined,
        }))
        .concat([
          {
            key: "actions",
            label: "",
            render: (row) => (
              <div className="flex gap-2">
                <button
                  className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-cream"
                  title="Edit"
                  onClick={() => openEditor(row)}
                >
                  <Edit3 size={16} />
                </button>
                <button
                  className="rounded-lg p-2 text-stone-400 hover:bg-red-950 hover:text-red-300"
                  title="Remove"
                  onClick={() => setDeleting(row)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ),
          },
        ]),
    [fields],
  );
  const submit = ({ name, price, description }) => {
    const values = {
      [primaryField]: name,
      ...(description ? { description } : {}),
      ...(fields.includes("price") && price !== ""
        ? { price: Number(price) }
        : {}),
    };
    if (editing) update.mutate({ resource, id: editing.id, values });
    else create.mutate({ resource, values });
  };
  const mutationError = create.error || update.error;
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        action={createLabel}
        onAction={() => openEditor()}
      />
      <SearchInput value={term} onChange={setTerm} />
      <div className="mt-5">
        {query.error ? (
          <ErrorState message={query.error.message} />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            isLoading={query.isLoading}
          />
        )}
      </div>
      <FormModal
        open={modal}
        onClose={closeModal}
        title={editing ? `Edit ${title.slice(0, -1)}` : createLabel}
      >
        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <FormInput
            label={primaryField.replaceAll("_", " ")}
            {...register("name")}
            error={errors.name?.message}
          />
          {fields.includes("price") && (
            <FormInput
              label="Price"
              type="number"
              step="0.01"
              {...register("price")}
              error={errors.price?.message}
            />
          )}
          <FormTextarea
            label="Description / notes"
            {...register("description")}
          />
          {mutationError && (
            <p className="text-sm text-red-300">{mutationError.message}</p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={closeModal}
            >
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={create.isPending || update.isPending}
            >
              {create.isPending || update.isPending ? "Saving…" : "Save record"}
            </button>
          </div>
        </form>
      </FormModal>
      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate({ resource, id: deleting.id })}
        title={`Remove ${title.slice(0, -1)}`}
        message="This record will be hidden from the app but kept in the database for audit history."
        danger
      />
    </>
  );
}
