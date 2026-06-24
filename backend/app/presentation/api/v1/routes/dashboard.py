from collections import defaultdict
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from app.core.response import success
from app.presentation.dependencies import current_user
from app.infrastructure.database.supabase_client import get_supabase

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
PH_TIME = timezone(timedelta(hours=8))


def months_before(value: datetime, months: int) -> datetime:
    month, year = value.month - months, value.year
    while month <= 0:
        year -= 1
        month += 12
    return value.replace(year=year, month=month, day=1, hour=0, minute=0, second=0, microsecond=0)


@router.get("/summary")
def summary(user: dict = Depends(current_user)):
    client = get_supabase()
    now = datetime.now(PH_TIME)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    history_start = months_before(now, 5)
    history_orders = client.table("orders").select("id,order_number,created_at,total_amount,discount_amount,change_amount,package_id").eq("order_status", "completed").is_("deleted_at", "null").gte("created_at", history_start.isoformat()).order("created_at", desc=True).execute().data or []
    today_orders = [order for order in history_orders if datetime.fromisoformat(order["created_at"].replace("Z", "+00:00")).astimezone(PH_TIME) >= today_start]
    today_ids = [order["id"] for order in today_orders]
    payments = client.table("payments").select("order_id,amount,payment_methods(name,type)").in_("order_id", today_ids).execute().data if today_ids else []
    expenses = client.table("expenses").select("amount").eq("date_paid", now.date().isoformat()).is_("deleted_at", "null").execute().data or []
    package_ids = list({order["package_id"] for order in history_orders if order.get("package_id")})
    packages = client.table("packages").select("id,name").in_("id", package_ids).execute().data if package_ids else []
    package_map = {package["id"]: package["name"] for package in packages}

    payment_totals: dict[str, float] = defaultdict(float)
    for payment in payments:
        payment_totals[(payment.get("payment_methods") or {}).get("name", "Other")] += float(payment["amount"])
    payment_totals["Cash"] -= sum(float(order.get("change_amount") or 0) for order in today_orders)
    payment_totals = {name: amount for name, amount in payment_totals.items() if amount > 0}

    monthly_totals, daily_totals = {}, {}
    monthly_labels, daily_labels = [], []
    for offset in range(5, -1, -1):
        month = months_before(now, offset).strftime("%Y-%m")
        monthly_totals[month] = 0
        monthly_labels.append(month)
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).date().isoformat()
        daily_totals[day] = 0
        daily_labels.append(day)
    package_totals: dict[str, int] = defaultdict(int)
    for order in history_orders:
        timestamp = datetime.fromisoformat(order["created_at"].replace("Z", "+00:00")).astimezone(PH_TIME)
        month_key, day_key = timestamp.strftime("%Y-%m"), timestamp.date().isoformat()
        if month_key in monthly_totals:
            monthly_totals[month_key] += float(order["total_amount"])
        if day_key in daily_totals:
            daily_totals[day_key] += float(order["total_amount"])
        package_totals[package_map.get(order.get("package_id"), "Other")] += 1

    active = client.table("shifts").select("id,start_date_time,starting_cash").eq("cashier_id", user["id"]).eq("status", "open").limit(1).execute().data
    recent_orders = [{"order_number": order["order_number"], "package_name": package_map.get(order.get("package_id"), "Package"), "total_amount": order["total_amount"], "created_at": order["created_at"]} for order in history_orders[:5]]
    total_sales = sum(float(order["total_amount"]) for order in today_orders)
    total_discounts = sum(float(order.get("discount_amount") or 0) for order in today_orders)
    total_expenses = sum(float(expense["amount"]) for expense in expenses)
    return success({
        "total_sales_today": total_sales,
        "completed_orders": len(today_orders),
        "discounts_today": total_discounts,
        "cash_sales": payment_totals.get("Cash", 0),
        "non_cash_sales": sum(amount for name, amount in payment_totals.items() if name != "Cash"),
        "total_expenses": total_expenses,
        "net_income": total_sales - total_expenses,
        "active_shift": active[0] if active else None,
        "recent_orders": recent_orders,
        "charts": {
            "monthly_revenue": [{"label": datetime.strptime(key, "%Y-%m").strftime("%b"), "value": monthly_totals[key]} for key in monthly_labels],
            "daily_revenue": [{"label": datetime.fromisoformat(key).strftime("%a"), "value": daily_totals[key]} for key in daily_labels],
            "payment_methods": [{"name": name, "value": value} for name, value in payment_totals.items()],
            "popular_packages": [{"name": name, "value": value} for name, value in sorted(package_totals.items(), key=lambda item: item[1], reverse=True)[:5]],
        },
    })
