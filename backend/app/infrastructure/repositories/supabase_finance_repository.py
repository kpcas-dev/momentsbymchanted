from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from uuid import uuid4
from secrets import choice
from string import ascii_uppercase
from app.infrastructure.database.supabase_client import get_supabase
from app.domain.repositories.finance import ShiftRepository, FinancialRepository
from app.core.exceptions import AppException
from app.core.config import get_settings

_local_shifts: dict[str, dict[str, Any]] = {}
_local_turnovers: dict[str, dict[str, Any]] = {}
_local_payments: list[dict[str, Any]] = []
_local_orders: list[dict[str, Any]] = []


class SupabaseShiftRepository(ShiftRepository):
    def active_for_cashier(self, cashier_id: str) -> dict[str, Any] | None:
        client = get_supabase()
        if not client:
            return next((shift for shift in _local_shifts.values() if shift["cashier_id"] == cashier_id and shift["status"] == "open"), None)
        result = client.table("shifts").select("*").eq("cashier_id", cashier_id).eq("status", "open").limit(1).execute()
        return result.data[0] if result.data else None

    def create(self, values: dict[str, Any]) -> dict[str, Any]:
        client = get_supabase(); values = {"id": str(uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **values}
        if not client:
            _local_shifts[values["id"]] = values
            return values
        try:
            return client.table("shifts").insert(values).execute().data[0]
        except Exception as exc:
            raise AppException(f"Could not open the store: {exc}", 400) from exc

    def close(self, shift_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        client = get_supabase()
        if not client:
            shift = _local_shifts.get(shift_id)
            if shift and shift["status"] == "open": shift.update(values); return shift
            return None
        result = client.table("shifts").update(values).eq("id", shift_id).eq("status", "open").execute()
        return result.data[0] if result.data else None

    def cash_summary(self, shift_id: str) -> tuple[Decimal, Decimal, Decimal]:
        client = get_supabase()
        if not client:
            shift = _local_shifts.get(shift_id, {})
            cash_sales = sum((Decimal(str(p["amount"])) for p in _local_payments if p.get("shift_id") == shift_id and p.get("payment_method_type") == "cash"), Decimal("0"))
            return Decimal(str(shift.get("starting_cash", 0))), cash_sales, Decimal("0")
        shift = client.table("shifts").select("starting_cash").eq("id", shift_id).single().execute().data
        payments = client.table("payments").select("order_id,amount,payment_methods(type)").eq("shift_id", shift_id).execute().data or []
        orders = client.table("orders").select("id,change_amount").eq("shift_id", shift_id).eq("order_status", "completed").execute().data or []
        expenses = client.table("expenses").select("amount").eq("shift_id", shift_id).eq("paid_from_cash_drawer", True).execute().data or []
        cash_tendered = sum((Decimal(str(p["amount"])) for p in payments if p.get("payment_methods", {}).get("type") == "cash"), Decimal("0"))
        change_given = sum((Decimal(str(order.get("change_amount") or 0)) for order in orders), Decimal("0"))
        cash_sales = cash_tendered - change_given
        cash_expenses = sum((Decimal(str(e["amount"])) for e in expenses), Decimal("0"))
        return Decimal(str(shift["starting_cash"])), cash_sales, cash_expenses

    def payment_method_balances(self, shift_id: str) -> list[dict[str, Any]]:
        client = get_supabase()
        if not client:
            grouped: dict[str, Decimal] = {}
            for payment in _local_payments:
                if payment.get("shift_id") == shift_id:
                    key = payment.get("payment_method_type", "other").replace("_", " ").title()
                    grouped[key] = grouped.get(key, Decimal("0")) + Decimal(str(payment["amount"]))
            return [{"name": name, "amount": str(amount)} for name, amount in grouped.items()]
        records = client.table("payments").select("order_id,amount,payment_methods(name,type)").eq("shift_id", shift_id).execute().data or []
        orders = client.table("orders").select("id,change_amount").eq("shift_id", shift_id).eq("order_status", "completed").execute().data or []
        grouped: dict[str, Decimal] = {}
        for payment in records:
            method = payment.get("payment_methods") or {}; name = method.get("name", "Other")
            grouped[name] = grouped.get(name, Decimal("0")) + Decimal(str(payment["amount"]))
        grouped["Cash"] = grouped.get("Cash", Decimal("0")) - sum((Decimal(str(order.get("change_amount") or 0)) for order in orders), Decimal("0"))
        return [{"name": name, "amount": str(amount)} for name, amount in grouped.items() if amount != 0]

    def create_turnover(self, values: dict[str, Any]) -> dict[str, Any]:
        client = get_supabase(); values = {"id": str(uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **values}
        if not client:
            _local_turnovers[values["id"]] = values
            return values
        return client.table("shift_turnovers").insert(values).execute().data[0]

    def find_turnover(self, turnover_id: str) -> dict[str, Any] | None:
        client = get_supabase()
        if not client: return _local_turnovers.get(turnover_id)
        result = client.table("shift_turnovers").select("*").eq("id", turnover_id).limit(1).execute()
        return result.data[0] if result.data else None

    def pending_turnovers(self) -> list[dict[str, Any]]:
        client = get_supabase()
        if not client: return [item for item in _local_turnovers.values() if item.get("approval_status") == "pending"]
        return client.table("shift_turnovers").select("*").eq("approval_status", "pending").order("created_at", desc=True).execute().data or []

    def review_turnover(self, turnover_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        client = get_supabase()
        if not client:
            turnover = _local_turnovers.get(turnover_id)
            if turnover: turnover.update(values); return turnover
            return None
        result = client.table("shift_turnovers").update(values).eq("id", turnover_id).eq("approval_status", "pending").execute()
        return result.data[0] if result.data else None

    def set_shift_status(self, shift_id: str, status: str) -> None:
        client = get_supabase()
        if not client:
            if shift_id in _local_shifts: _local_shifts[shift_id]["status"] = status
            return
        client.table("shifts").update({"status": status}).eq("id", shift_id).execute()

    def delete_verified_payment_proofs(self, shift_id: str) -> None:
        client = get_supabase()
        if not client: return
        records = client.table("payments").select("id,proof_of_payment_path").eq("shift_id", shift_id).not_.is_("proof_of_payment_path", "null").execute().data or []
        paths = [record["proof_of_payment_path"] for record in records if record.get("proof_of_payment_path")]
        if paths:
            client.storage.from_(get_settings().payment_proof_bucket).remove(paths)
            client.table("payments").update({"proof_of_payment_url": None, "proof_of_payment_path": None}).eq("shift_id", shift_id).execute()


class SupabaseFinancialRepository(FinancialRepository):
    def next_order_number(self) -> str:
        """YYMMDD + random cashier-safe letters + daily sequence, e.g. 260815AX0001."""
        now = datetime.now(timezone(timedelta(hours=8)))
        date_prefix = now.strftime("%y%m%d")
        collision_tag = "".join(choice(ascii_uppercase) for _ in range(2))
        client = get_supabase()
        if not client:
            sequence = sum(1 for order in _local_orders if str(order.get("order_number", "")).startswith(date_prefix)) + 1
        else:
            result = client.table("orders").select("id", count="exact").like("order_number", f"{date_prefix}%").execute()
            sequence = (result.count or 0) + 1
        return f"{date_prefix}{collision_tag}{sequence:04d}"

    def find_payment_reference(self, reference_number: str) -> dict[str, Any] | None:
        client = get_supabase()
        if not client: return next((p for p in _local_payments if p.get("reference_number") == reference_number), None)
        result = client.table("payments").select("id").eq("reference_number", reference_number).limit(1).execute()
        return result.data[0] if result.data else None

    def create_order_with_payments(self, order: dict[str, Any], payments: list[dict[str, Any]]) -> dict[str, Any]:
        client = get_supabase(); order = {"id": str(uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **order}
        add_on_items = order.pop("_add_on_items", [])
        if not client:
            records = [{"id": str(uuid4()), "order_id": order["id"], "created_at": datetime.now(timezone.utc).isoformat(), **payment} for payment in payments]
            _local_orders.append(order)
            _local_payments.extend(records)
            return {**order, "payments": records}
        saved_order = client.table("orders").insert(order).execute().data[0]
        records = [{"id": str(uuid4()), "order_id": saved_order["id"], "created_at": datetime.now(timezone.utc).isoformat(), **payment} for payment in payments]
        if records: client.table("payments").insert(records).execute()
        if add_on_items:
            quantities = {item["addon_id"]: int(item.get("quantity", 1)) for item in add_on_items}
            addons = client.table("addons").select("*").in_("id", list(quantities)).eq("is_active", True).execute().data or []
            package = client.table("packages").select("price").eq("id", saved_order["package_id"]).single().execute().data
            package_price = Decimal(str(package["price"]))
            def addon_price(addon: dict) -> Decimal:
                if addon.get("pricing_type") == "package_percentage":
                    raw = package_price * Decimal(str(addon.get("package_price_percentage") or 0))
                    increment = Decimal(str(addon.get("round_to_nearest") or 1))
                    return (raw / increment).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * increment
                return Decimal(str(addon["price"]))
            items = [{"id": str(uuid4()), "order_id": saved_order["id"], "item_type": "addon", "addon_id": addon["id"], "description": addon["name"], "quantity": quantities[addon["id"]], "unit_price": str(addon_price(addon)), "total_price": str(addon_price(addon) * quantities[addon["id"]])} for addon in addons]
            if items: client.table("order_items").insert(items).execute()
        return {**saved_order, "payments": records}
