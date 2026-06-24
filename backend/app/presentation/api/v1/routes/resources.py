from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from app.core.exceptions import AppException, NotFoundError, ForbiddenError
from app.core.response import no_content, success
from app.infrastructure.repositories.supabase_repository import SupabaseRepository
from app.presentation.dependencies import require_roles
from app.presentation.schemas.common import ResourcePayload
from app.shared.pagination import pagination_meta
from app.infrastructure.database.supabase_client import get_supabase

router = APIRouter(tags=["Business Resources"])


class InventoryBatchPayload(BaseModel):
    quantity_received: Decimal = Field(gt=0)
    unit_cost: Decimal = Field(ge=0)
    supplier: str | None = None
    source_reference: str | None = None
RESOURCE_ROLES = {
    "customers": ("admin", "manager", "cashier"), "bookings": ("admin", "manager", "cashier"), "orders": ("admin", "manager", "cashier"), "payments": ("admin", "manager", "cashier"),
    "packages": ("admin", "manager"), "addons": ("admin", "manager"), "promos": ("admin",), "payment-methods": ("admin",),
    "expenses": ("admin", "manager", "cashier"), "inventory": ("admin", "manager"), "reports": ("admin", "manager"), "settings": ("admin",), "users": ("admin",), "turnovers": ("admin", "manager"),
}


def repo_for(resource: str) -> SupabaseRepository:
    if resource not in RESOURCE_ROLES: raise NotFoundError()
    tables = {"inventory": "inventory_items", "turnovers": "shift_turnovers"}
    non_soft_delete_tables = {"payments", "turnovers", "settings"}
    active_status_resources = {"packages", "addons", "inventory", "payment-methods"}
    no_updated_at_resources = {"inventory", "payment-methods"}
    return SupabaseRepository(tables.get(resource, resource.replace("-", "_")), supports_soft_delete=resource not in non_soft_delete_tables, supports_active_status=resource in active_status_resources, supports_updated_at=resource not in no_updated_at_resources)


def authorize(resource: str, user: dict) -> None:
    if user["role"] not in RESOURCE_ROLES.get(resource, ()):
        raise ForbiddenError()


@router.get("/{resource}")
def list_resources(resource: str, page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100), user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    authorize(resource, user)
    include_inactive = resource == "packages" and user["role"] in ("admin", "manager")
    items, total = repo_for(resource).list(page=page, page_size=page_size, include_inactive=include_inactive)
    return success(items, "Data fetched successfully.", pagination=pagination_meta(page, page_size, total))


@router.get("/inventory/{inventory_id}/batches")
def list_inventory_batches(inventory_id: str, _: dict = Depends(require_roles("admin", "manager"))):
    client = get_supabase()
    if not client: return success([])
    try:
        return success(client.table("inventory_batches").select("*").eq("inventory_item_id", inventory_id).order("received_at", desc=True).execute().data or [])
    except Exception as exc:
        raise AppException("Inventory batches need docs/010-inventory-batches.sql before they can be viewed.", 400) from exc


@router.post("/inventory/{inventory_id}/batches", status_code=201)
def receive_inventory_batch(inventory_id: str, payload: InventoryBatchPayload, user: dict = Depends(require_roles("admin", "manager"))):
    client = get_supabase()
    if not client: raise AppException("Inventory batches require a configured database.", 500)
    try:
        item = client.table("inventory_items").select("quantity").eq("id", inventory_id).single().execute().data
        batch = {"inventory_item_id": inventory_id, "quantity_received": str(payload.quantity_received), "quantity_remaining": str(payload.quantity_received), "unit_cost": str(payload.unit_cost), "supplier": payload.supplier, "source_reference": payload.source_reference, "received_at": datetime.now(timezone.utc).isoformat(), "created_by": user["id"]}
        saved = client.table("inventory_batches").insert(batch).execute().data[0]
        client.table("inventory_items").update({"quantity": str(Decimal(str(item["quantity"])) + payload.quantity_received), "cost": str(payload.unit_cost)}).eq("id", inventory_id).execute()
        client.table("inventory_movements").insert({"inventory_item_id": inventory_id, "inventory_batch_id": saved["id"], "movement_type": "stock_in", "quantity": str(payload.quantity_received), "notes": payload.source_reference or "Stock batch received", "created_by": user["id"]}).execute()
        return success(saved, "Inventory batch received successfully.", 201)
    except Exception as exc:
        raise AppException("Could not receive stock batch. Run docs/010-inventory-batches.sql first.", 400) from exc


@router.post("/{resource}", status_code=201)
def create_resource(resource: str, payload: ResourcePayload, user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    authorize(resource, user)
    return success(repo_for(resource).create(payload.model_dump()), "Resource created successfully.", 201)


@router.patch("/{resource}/{resource_id}")
def update_resource(resource: str, resource_id: str, payload: ResourcePayload, user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    authorize(resource, user)
    try:
        record = repo_for(resource).update(resource_id, payload.model_dump())
    except Exception as exc:
        if resource == "payment-methods" and ("logo_url" in str(exc) or "logo_path" in str(exc)):
            raise AppException("Payment logos need the database update in docs/008-payment-method-logos.sql before they can be saved.", 400) from exc
        if resource == "packages" and ("image_url" in str(exc) or "image_path" in str(exc)):
            raise AppException("Package images need the database update in docs/007-package-images-and-addon-quantity.sql before they can be saved.", 400) from exc
        if resource in ("packages", "payment-methods") and "display_order" in str(exc):
            raise AppException("POS ordering needs the database update in docs/009-pos-display-order.sql before it can be saved.", 400) from exc
        raise AppException("Could not update this record.", 500) from exc
    if not record: raise NotFoundError()
    return success(record, "Resource updated successfully.")


@router.delete("/{resource}/{resource_id}", status_code=204)
def delete_resource(resource: str, resource_id: str, user: dict = Depends(require_roles("admin", "manager"))):
    authorize(resource, user)
    if not repo_for(resource).soft_delete(resource_id, user["id"]): raise NotFoundError()
    return no_content()
