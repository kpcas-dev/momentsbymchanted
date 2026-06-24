from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from app.domain.repositories.base import Repository
from app.infrastructure.database.supabase_client import get_supabase


class SupabaseRepository(Repository):
    """The sole generic location for Supabase table operations."""
    def __init__(self, table: str, supports_soft_delete: bool = True, supports_active_status: bool = False, supports_updated_at: bool = True):
        self.table, self.supports_soft_delete, self.supports_active_status, self.supports_updated_at = table, supports_soft_delete, supports_active_status, supports_updated_at

    def find_by_id(self, resource_id: str) -> dict[str, Any] | None:
        client = get_supabase()
        if not client:
            return None
        query = client.table(self.table).select("*").eq("id", resource_id)
        if self.supports_soft_delete:
            query = query.is_("deleted_at", "null")
        if self.supports_active_status:
            query = query.eq("is_active", True)
        result = query.limit(1).execute()
        return result.data[0] if result.data else None

    def list(self, *, page: int = 1, page_size: int = 10, filters: dict[str, Any] | None = None, include_inactive: bool = False) -> tuple[list[dict[str, Any]], int]:
        client = get_supabase()
        if not client:
            return [], 0
        query = client.table(self.table).select("*", count="exact")
        if self.supports_soft_delete:
            query = query.is_("deleted_at", "null")
        if self.supports_active_status and not include_inactive:
            query = query.eq("is_active", True)
        for key, value in (filters or {}).items():
            if value is not None:
                query = query.eq(key, value)
        result = query.range((page - 1) * page_size, page * page_size - 1).execute()
        return result.data or [], result.count or 0

    def create(self, values: dict[str, Any]) -> dict[str, Any]:
        client = get_supabase()
        values = {"id": str(uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **values}
        if not client:
            return values
        result = client.table(self.table).insert(values).execute()
        return result.data[0]

    def update(self, resource_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        client = get_supabase()
        if self.supports_updated_at:
            values["updated_at"] = datetime.now(timezone.utc).isoformat()
        if not client:
            return None
        result = client.table(self.table).update(values).eq("id", resource_id).is_("deleted_at", "null").execute()
        return result.data[0] if result.data else None

    def soft_delete(self, resource_id: str, actor_id: str) -> bool:
        if self.supports_soft_delete:
            # `deleted_at` is the durable audit marker shared by every soft-deletable table.
            # Not every table has an `updated_by` column, so do not make deletion fail on it.
            return self.update(resource_id, {"deleted_at": datetime.now(timezone.utc).isoformat()}) is not None
        if self.supports_active_status:
            return self.update(resource_id, {"is_active": False}) is not None
        return False
