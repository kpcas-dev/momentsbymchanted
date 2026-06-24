from datetime import datetime, timezone
from decimal import Decimal
from app.application.dto.finance import CreateOrderInput
from app.core.exceptions import AppException
from app.domain.repositories.finance import FinancialRepository, ShiftRepository
from app.domain.repositories.inventory import PackageInventoryRepository
from app.domain.repositories.promo import PromoRepository
from app.application.services.promo_service import PromoService


class PosService:
    def __init__(self, shifts: ShiftRepository, financial: FinancialRepository, inventory: PackageInventoryRepository, promos: PromoRepository):
        self.shifts, self.financial, self.inventory, self.promos = shifts, financial, inventory, promos

    def create_order(self, cashier_id: str, payload: CreateOrderInput) -> dict:
        shift = self.shifts.active_for_cashier(cashier_id)
        if not shift:
            raise AppException("An active shift is required before creating a POS transaction.", 400)
        requirements = self.inventory.requirements_for_package(payload.package_id)
        if not requirements:
            raise AppException("This package has no inventory recipe. Ask a manager to configure its supplies before selling it.", 400)
        unavailable = [requirement for requirement in requirements if float(requirement.get("inventory_items", {}).get("quantity", 0)) < float(requirement["quantity_required"])]
        if unavailable:
            items = ", ".join(requirement.get("inventory_items", {}).get("item_name", "an item") for requirement in unavailable)
            raise AppException(f"Insufficient inventory for: {items}.", 409)
        promo, discount = (None, Decimal("0")) if not payload.promo_code else PromoService(self.promos).calculate(payload.promo_code, payload.package_id, payload.subtotal, payload.package_amount)
        final_total = payload.subtotal - discount
        paid = sum((p.amount for p in payload.payments), Decimal("0"))
        if paid < final_total: raise AppException("Payment total is lower than the discounted order total.", 400)
        change = max(Decimal("0"), paid - final_total)
        order = {
            "order_number": "",
            "cashier_id": cashier_id, "shift_id": shift["id"], "customer_id": payload.customer_id,
            "package_id": payload.package_id, "subtotal": str(payload.subtotal), "discount_amount": str(discount),
            "discount_code": payload.promo_code, "total_amount": str(final_total), "total_paid": str(paid),
            "change_amount": str(change), "payment_status": "paid", "order_status": "completed", "_add_on_items": [item.model_dump() for item in payload.add_on_items] or [{"addon_id": add_on_id, "quantity": 1} for add_on_id in payload.add_on_ids],
        }
        payments = [{**payment.model_dump(), "amount": str(payment.amount), "shift_id": shift["id"], "received_by_user_id": cashier_id, "payment_date": datetime.now(timezone.utc).isoformat()} for payment in payload.payments]
        completed = None
        for _ in range(5):
            try:
                order["order_number"] = self.financial.next_order_number()
                completed = self.financial.create_order_with_payments(order, payments)
                break
            except Exception as exc:
                # Two cashiers can generate the same two-letter tag at the same instant.
                # The database unique constraint remains the final guard; retry only its collision.
                if "duplicate" not in str(exc).lower() or "order_number" not in str(exc).lower():
                    raise
        if not completed:
            raise AppException("Could not reserve a unique receipt number. Please retry the transaction.", 409)
        self.inventory.consume_for_order(payload.package_id, completed["id"], cashier_id)
        if promo: self.promos.record_usage(promo["id"], completed["id"], str(discount), cashier_id)
        return completed
