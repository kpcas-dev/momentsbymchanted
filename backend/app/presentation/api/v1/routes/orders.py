from datetime import datetime, time
from fastapi import APIRouter, Depends, Query
from app.core.response import success
from app.infrastructure.database.supabase_client import get_supabase
from app.core.exceptions import AppException, ForbiddenError
from app.presentation.dependencies import current_user, require_roles
from app.shared.pagination import pagination_meta

router = APIRouter(prefix="/orders", tags=["Orders"])
OWNER_EMAIL = "ken.panlilio.cas@gmail.com"


def owner_database_client(user: dict):
    client = get_supabase()
    if not client:
        raise AppException("Order management requires a configured database.", 500)
    try:
        profile = client.table("users").select("email").eq("id", user["id"]).single().execute().data
    except Exception as exc:
        raise ForbiddenError("Only the designated owner can clear orders.") from exc
    if (profile or {}).get("email", "").casefold() != OWNER_EMAIL:
        raise ForbiddenError("Only the designated owner can clear orders.")
    return client


def chunks(values: list[str], size: int = 250):
    for start in range(0, len(values), size):
        yield values[start : start + size]


@router.delete("/all")
def clear_all_orders(user: dict = Depends(current_user)):
    """Permanently clear orders and their dependent records for the designated owner only."""
    client = owner_database_client(user)
    try:
        result = client.table("orders").select("id", count="exact").execute()
        order_ids = [record["id"] for record in (result.data or [])]
        for order_id_chunk in chunks(order_ids):
            client.table("promo_usages").delete().in_("order_id", order_id_chunk).execute()
            client.table("payments").delete().in_("order_id", order_id_chunk).execute()
            client.table("order_items").delete().in_("order_id", order_id_chunk).execute()
            client.table("orders").delete().in_("id", order_id_chunk).execute()
        return success({"deleted_orders": len(order_ids)}, "All orders were permanently cleared.")
    except Exception as exc:
        raise AppException("Could not clear all orders. No further changes were made after the failed step.", 500) from exc


@router.get("")
def list_orders(
    page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
    date_from: str | None = None, date_to: str | None = None, package_id: str | None = None,
    _: dict = Depends(require_roles("admin", "manager", "cashier")),
):
    client = get_supabase()
    query = client.table("orders").select("*", count="exact").is_("deleted_at", "null").eq("order_status", "completed")
    if package_id: query = query.eq("package_id", package_id)
    if date_from: query = query.gte("created_at", f"{date_from}T00:00:00+08:00")
    if date_to: query = query.lte("created_at", f"{date_to}T23:59:59.999999+08:00")
    result = query.order("created_at", desc=True).range((page - 1) * page_size, page * page_size - 1).execute()
    orders = result.data or []; ids = [order["id"] for order in orders]
    package_ids = list({order["package_id"] for order in orders if order.get("package_id")}); cashier_ids = list({order["cashier_id"] for order in orders if order.get("cashier_id")})
    packages = client.table("packages").select("id,name").in_("id", package_ids).execute().data if package_ids else []
    cashiers = client.table("users").select("id,full_name").in_("id", cashier_ids).execute().data if cashier_ids else []
    payments = client.table("payments").select("order_id,amount,payment_provider,payment_method_type,sender_account_name,sender_account_number,reference_number,proof_of_payment_url,payment_date,payment_methods(name,type)").in_("order_id", ids).execute().data if ids else []
    items = client.table("order_items").select("order_id,description,quantity,total_price,item_type").in_("order_id", ids).execute().data if ids else []
    package_map = {item["id"]: item["name"] for item in packages}; cashier_map = {item["id"]: item["full_name"] for item in cashiers}
    for order in orders:
        order["package_name"] = package_map.get(order.get("package_id"), "—")
        order["cashier_name"] = cashier_map.get(order.get("cashier_id"), "—")
        order["payments"] = [payment for payment in payments if payment["order_id"] == order["id"]]
        order["add_ons"] = [item for item in items if item["order_id"] == order["id"] and item["item_type"] == "addon"]
    return success(orders, "Orders fetched successfully.", pagination=pagination_meta(page, page_size, result.count or 0))
