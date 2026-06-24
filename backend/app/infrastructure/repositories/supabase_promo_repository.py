from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from app.domain.repositories.promo import PromoRepository
from app.infrastructure.database.supabase_client import get_supabase


class SupabasePromoRepository(PromoRepository):
    def find_by_code(self, code: str) -> dict[str, Any] | None:
        client = get_supabase()
        if not client: return None
        result = client.table("promos").select("*").ilike("code", code.strip()).is_("deleted_at", "null").limit(1).execute()
        return result.data[0] if result.data else None

    def create(self, values: dict[str, Any]) -> dict[str, Any]:
        client = get_supabase(); values = {"id": str(uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **values}
        return client.table("promos").insert(values).execute().data[0]

    def record_usage(self, promo_id: str, order_id: str, discount_amount: str, user_id: str) -> None:
        client = get_supabase()
        client.table("promo_usages").insert({"id": str(uuid4()), "promo_id": promo_id, "order_id": order_id, "discount_amount": discount_amount, "used_by": user_id}).execute()
        promo = client.table("promos").select("used_count").eq("id", promo_id).single().execute().data
        client.table("promos").update({"used_count": int(promo["used_count"]) + 1}).eq("id", promo_id).execute()
