from typing import Any
from app.core.exceptions import AppException
from app.domain.repositories.inventory import PackageInventoryRepository
from app.infrastructure.database.supabase_client import get_supabase


class SupabasePackageInventoryRepository(PackageInventoryRepository):
    def _client(self):
        client = get_supabase()
        if not client:
            raise AppException("Inventory recipes require a configured Supabase database.", 500)
        return client

    def requirements_for_package(self, package_id: str) -> list[dict[str, Any]]:
        try:
            result = self._client().table("package_inventory_requirements").select("inventory_item_id,quantity_required,inventory_items(item_name,quantity,unit)").eq("package_id", package_id).execute()
            return result.data or []
        except Exception as exc:
            raise AppException("Inventory recipe tables are not ready. Run docs/003-package-inventory-recipes.sql in Supabase.", 500) from exc

    def replace_requirements(self, package_id: str, requirements: list[dict[str, Any]]) -> list[dict[str, Any]]:
        client = self._client()
        try:
            client.table("package_inventory_requirements").delete().eq("package_id", package_id).execute()
            if requirements:
                client.table("package_inventory_requirements").insert([{**requirement, "package_id": package_id} for requirement in requirements]).execute()
            return self.requirements_for_package(package_id)
        except Exception as exc:
            raise AppException("Could not save the package inventory recipe.", 500) from exc

    def consume_for_order(self, package_id: str, order_id: str, actor_id: str) -> None:
        try:
            self._client().rpc("consume_package_inventory", {"p_package_id": package_id, "p_order_id": order_id, "p_actor_id": actor_id}).execute()
        except Exception as exc:
            raise AppException("The order could not update inventory. No receipt was issued; review stock and try again.", 409) from exc
