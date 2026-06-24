from decimal import Decimal
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from app.core.response import success
from app.core.exceptions import AppException
from app.infrastructure.repositories.supabase_inventory_repository import SupabasePackageInventoryRepository
from app.infrastructure.database.supabase_client import get_supabase
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/packages", tags=["Package Inventory Recipes"])


class InventoryRequirement(BaseModel):
    inventory_item_id: str
    quantity_required: Decimal = Field(gt=0)


class PackageRecipePayload(BaseModel):
    requirements: list[InventoryRequirement]


@router.get("/pos-ready")
def pos_ready_packages(_: dict = Depends(require_roles("admin", "manager", "cashier"))):
    """Only expose active packages that a manager has given an inventory recipe."""
    client = get_supabase()
    if not client:
        return success([])
    try:
        packages = client.table("packages").select("*").eq("is_active", True).is_("deleted_at", "null").execute().data or []
        requirements = client.table("package_inventory_requirements").select("package_id,quantity_required,inventory_items(cost)").execute().data or []
        configured_ids = {row["package_id"] for row in requirements}
        return success([package for package in packages if package["id"] in configured_ids])
    except Exception as exc:
        raise AppException("Could not load POS-ready packages. Confirm the inventory recipe setup has been run.", 500) from exc


@router.get("/recipe-status")
def recipe_status(_: dict = Depends(require_roles("admin", "manager"))):
    client = get_supabase()
    if not client:
        return success([])
    try:
        rows = client.table("package_inventory_requirements").select("package_id,quantity_required,inventory_items(cost)").execute().data or []
        costs: dict[str, Decimal] = {}
        for row in rows:
            item = row.get("inventory_items") or {}
            costs[row["package_id"]] = costs.get(row["package_id"], Decimal("0")) + Decimal(str(row["quantity_required"])) * Decimal(str(item.get("cost") or 0))
        return success([{"package_id": package_id, "raw_cost": str(cost)} for package_id, cost in costs.items()])
    except Exception as exc:
        raise AppException("Could not load package recipe status. Confirm the inventory recipe setup has been run.", 500) from exc


@router.get("/{package_id}/inventory-requirements")
def package_recipe(package_id: str, _: dict = Depends(require_roles("admin", "manager"))):
    return success(SupabasePackageInventoryRepository().requirements_for_package(package_id))


@router.put("/{package_id}/inventory-requirements")
def save_package_recipe(package_id: str, payload: PackageRecipePayload, _: dict = Depends(require_roles("admin", "manager"))):
    values = [requirement.model_dump(mode="json") for requirement in payload.requirements]
    return success(SupabasePackageInventoryRepository().replace_requirements(package_id, values), "Package inventory recipe saved successfully.")
