from datetime import datetime, time
from fastapi import APIRouter, Depends, Query
from app.core.response import success
from app.infrastructure.database.supabase_client import get_supabase
from app.presentation.dependencies import require_roles
from app.shared.pagination import pagination_meta

router = APIRouter(prefix="/orders", tags=["Orders"])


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
