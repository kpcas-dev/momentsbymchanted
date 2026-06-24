import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ImagePlus,
  Minus,
  Package,
  Plus,
  Trash2,
} from "lucide-react";
import { PageHeader } from "../../../components/common/PageHeader";
import { AmountDisplay } from "../../../components/common/AmountDisplay";
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from "../../../components/forms/FormFields";
import { FormModal } from "../../../components/forms/FormModal";
import { ConfirmModal } from "../../../components/forms/ConfirmModal";
import { ErrorState } from "../../../components/feedback/States";
import { api } from "../../../lib/api";
import { compressImage } from "../../../lib/imageUpload";
import { queryTimes } from "../../../lib/queryClient";
import { useCatalogQuery } from "../../catalog/hooks/useCatalogQueries";

const blank = {
  name: "",
  price: "",
  description: "",
  image_url: "",
  image_path: "",
  is_active: true,
};
const emptyLine = () => ({ inventory_item_id: "", quantity_required: 1 });

export function PackagesPage() {
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [values, setValues] = useState(blank);
  const [preview, setPreview] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [lines, setLines] = useState([emptyLine()]);
  const client = useQueryClient();
  const packages = useCatalogQuery("packages", "/packages");
  const inventory = useCatalogQuery("inventory", "/inventory");
  const recipeStatus = useQuery({
    queryKey: ["catalog", "package-recipe-status"],
    queryFn: () => api.get("/packages/recipe-status"),
    ...queryTimes.catalog,
  });
  const recipe = useQuery({
    queryKey: ["package-recipe", editing?.id],
    queryFn: () => api.get(`/packages/${editing.id}/inventory-requirements`),
    enabled: Boolean(editing?.id),
  });
  useEffect(() => {
    if (recipe.data)
      setLines(
        recipe.data.data.length
          ? recipe.data.data.map((item) => ({
              inventory_item_id: item.inventory_item_id,
              quantity_required: item.quantity_required,
            }))
          : [emptyLine()],
      );
  }, [recipe.data]);
  const close = () => {
    setModal(false);
    setEditing(null);
    setValues(blank);
    setPreview("");
    setLines([emptyLine()]);
  };
  const save = useMutation({
    mutationFn: async ({ id, data, requirements }) => {
      const result = id
        ? await api.patch(`/packages/${id}`, data)
        : await api.post("/packages", data);
      const packageId = result.data.id;
      await api.put(`/packages/${packageId}/inventory-requirements`, {
        requirements,
      });
      return result;
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["catalog", "packages"] });
      client.invalidateQueries({ queryKey: ["pos", "packages"] });
      client.invalidateQueries({
        queryKey: ["catalog", "package-recipe-status"],
      });
      close();
    },
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/packages/${id}`),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["catalog", "packages"] });
      client.invalidateQueries({ queryKey: ["pos", "packages"] });
      setDeleting(null);
    },
  });
  const reorder = useMutation({
    mutationFn: async ({ item, neighbor }) => {
      const itemOrder = Number(item.display_order ?? 0);
      const neighborOrder = Number(neighbor.display_order ?? 0);
      await Promise.all([
        api.patch(`/packages/${item.id}`, { display_order: neighborOrder }),
        api.patch(`/packages/${neighbor.id}`, { display_order: itemOrder }),
      ]);
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["catalog", "packages"] });
      client.invalidateQueries({ queryKey: ["pos", "packages"] });
    },
  });
  const upload = useMutation({
    mutationFn: async (file) => {
      const body = new FormData();
      body.append("file", await compressImage(file, "package"));
      return api.post("/uploads/package-image", body, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: (result) => {
      setValues((current) => ({
        ...current,
        image_url: result.data.url,
        image_path: result.data.path,
      }));
      setPreview(result.data.url);
    },
  });
  const open = (record = null) => {
    setEditing(record);
    const data = record
      ? {
          name: record.name || "",
          price: record.price ?? "",
          description: record.description || "",
          image_url: record.image_url || "",
          image_path: record.image_path || "",
          is_active: record.is_active !== false,
        }
      : blank;
    setValues(data);
    setPreview(data.image_url);
    setLines([emptyLine()]);
    setModal(true);
  };
  const submit = (event) => {
    event.preventDefault();
    const requirements = lines
      .filter((line) => line.inventory_item_id)
      .map((line) => ({
        inventory_item_id: line.inventory_item_id,
        quantity_required: Number(line.quantity_required),
      }));
    const data = {
      name: values.name,
      price: Number(values.price),
      description: values.description,
      is_active: values.is_active,
    };
    if (values.image_url) {
      data.image_url = values.image_url;
      data.image_path = values.image_path;
    }
    save.mutate({
      id: editing?.id,
      data,
      requirements,
    });
  };
  const items = [...(packages.data?.data ?? [])].sort(
    (left, right) =>
      Number(left.display_order ?? 0) - Number(right.display_order ?? 0) ||
      left.name.localeCompare(right.name),
  );
  const inventoryItems =
    inventory.data?.data?.filter((item) => item.is_active !== false) ?? [];
  const configured = useMemo(
    () =>
      new Map(
        (recipeStatus.data?.data ?? []).map((item) => [
          item.package_id,
          item.raw_cost,
        ]),
      ),
    [recipeStatus.data],
  );
  return (
    <>
      <PageHeader
        title="Packages"
        description="Set up what cashiers can sell, including availability, visuals, and its required inventory recipe."
        action="Add package"
        onAction={() => open()}
      />
      {packages.error ? (
        <ErrorState message={packages.error.message} />
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => {
            const rawCost = configured.get(item.id);
            const hasRecipe = rawCost !== undefined;
            const status =
              item.is_active === false
                ? "Unavailable"
                : hasRecipe
                  ? "Available in POS"
                  : "Recipe needed";
            const statusClass =
              item.is_active === false
                ? "bg-stone-800 text-stone-400"
                : hasRecipe
                  ? "bg-emerald-950/60 text-emerald-300"
                  : "bg-amber-950/60 text-amber-200";
            return (
              <article key={item.id} className="surface overflow-hidden">
                <div className="aspect-[16/9] bg-stone-900">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-stone-600">
                      <Package size={34} />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-medium text-cream">{item.name}</h2>
                      <span
                        className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs ${statusClass}`}
                      >
                        {status}
                      </span>
                      <AmountDisplay
                        value={item.price}
                        className="mt-2 block font-semibold text-gold"
                      />
                      {hasRecipe && (
                        <p className="mt-1 text-xs text-stone-400">
                          Recipe cost <AmountDisplay value={rawCost} />
                        </p>
                      )}
                    </div>
                    <div className="flex">
                      <button
                        disabled={index === 0 || reorder.isPending}
                        className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-cream disabled:opacity-30"
                        aria-label={`Move ${item.name} earlier`}
                        onClick={() =>
                          reorder.mutate({ item, neighbor: items[index - 1] })
                        }
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        disabled={
                          index === items.length - 1 || reorder.isPending
                        }
                        className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-cream disabled:opacity-30"
                        aria-label={`Move ${item.name} later`}
                        onClick={() =>
                          reorder.mutate({ item, neighbor: items[index + 1] })
                        }
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-cream"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => open(item)}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        className="rounded-lg p-2 text-stone-400 hover:bg-red-950 hover:text-red-300"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => setDeleting(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  {item.description && (
                    <p className="mt-3 text-sm text-stone-400">
                      {item.description}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!packages.isLoading && !items.length && (
        <section className="surface mt-5 p-10 text-center text-stone-400">
          Create your first package to make it available in the POS.
        </section>
      )}
      <FormModal
        open={modal}
        onClose={close}
        title={editing ? "Edit package" : "Add package"}
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Package name"
              value={values.name}
              onChange={(event) =>
                setValues({ ...values, name: event.target.value })
              }
              required
            />
            <FormInput
              label="Price"
              type="number"
              min="0"
              step="0.01"
              value={values.price}
              onChange={(event) =>
                setValues({ ...values, price: event.target.value })
              }
              required
            />
          </div>
          <FormTextarea
            label="Description"
            value={values.description}
            onChange={(event) =>
              setValues({ ...values, description: event.target.value })
            }
          />
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-stone-800 px-4 py-3 text-sm text-stone-200">
            <span>
              <span className="block font-medium text-cream">
                Available in POS
              </span>
              <span className="mt-1 block text-xs text-stone-500">
                Requires a recipe below before cashiers can sell it.
              </span>
            </span>
            <input
              className="size-5 accent-wine"
              type="checkbox"
              checked={values.is_active}
              onChange={(event) =>
                setValues({ ...values, is_active: event.target.checked })
              }
            />
          </label>
          <div className="rounded-xl border border-dashed border-stone-700 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-cream">Package image</p>
                <p className="mt-1 text-xs text-stone-500">
                  Shown to cashiers in the POS. JPG, PNG, or WebP up to 5 MB.
                </p>
              </div>
              <label className="btn-secondary cursor-pointer">
                <ImagePlus size={16} />
                {upload.isPending ? "Uploading…" : "Choose image"}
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
            </div>
            {preview && (
              <img
                src={preview}
                alt="Package preview"
                className="mt-4 aspect-video w-full rounded-lg object-cover"
              />
            )}
            {upload.error && (
              <p className="mt-2 text-sm text-red-300">
                {upload.error.message}
              </p>
            )}
          </div>
          <section className="rounded-xl border border-stone-800 p-4">
            <div>
              <h3 className="font-medium text-cream">Inventory recipe</h3>
              <p className="mt-1 text-xs text-stone-500">
                Cashiers can only sell this package after you add at least one
                supply here.
              </p>
            </div>
            <div className="mt-4 space-y-3">
              {lines.map((line, index) => (
                <div
                  key={index}
                  className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]"
                >
                  <FormSelect
                    label={index ? "" : "Supply"}
                    value={line.inventory_item_id}
                    onChange={(event) =>
                      setLines(
                        lines.map((current, currentIndex) =>
                          currentIndex === index
                            ? {
                                ...current,
                                inventory_item_id: event.target.value,
                              }
                            : current,
                        ),
                      )
                    }
                  >
                    <option value="">Select supply</option>
                    {inventoryItems.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.item_name} ({item.quantity} {item.unit})
                      </option>
                    ))}
                  </FormSelect>
                  <FormInput
                    label={index ? "" : "Per sale"}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.quantity_required}
                    onChange={(event) =>
                      setLines(
                        lines.map((current, currentIndex) =>
                          currentIndex === index
                            ? {
                                ...current,
                                quantity_required: event.target.value,
                              }
                            : current,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label="Remove supply"
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines(
                        lines.filter(
                          (_, currentIndex) => currentIndex !== index,
                        ),
                      )
                    }
                    className="self-end rounded-lg p-3 text-stone-400 hover:bg-red-950 hover:text-red-300 disabled:opacity-30"
                  >
                    <Minus size={17} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn-secondary mt-3 px-3 py-2"
              onClick={() => setLines([...lines, emptyLine()])}
            >
              <Plus size={16} />
              Add supply
            </button>
          </section>
          {save.error && (
            <p className="text-sm text-red-300">{save.error.message}</p>
          )}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={save.isPending || upload.isPending}
            >
              {save.isPending ? "Saving…" : "Save package"}
            </button>
          </div>
        </form>
      </FormModal>
      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate(deleting.id)}
        title="Remove package"
        message="This package will be hidden from the POS but preserved for audit history."
        danger
      />
    </>
  );
}
