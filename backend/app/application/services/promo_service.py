from datetime import date
from decimal import Decimal
from app.core.exceptions import AppException
from app.domain.repositories.promo import PromoRepository


class PromoService:
    def __init__(self, repository: PromoRepository): self.repository = repository

    def calculate(self, code: str, package_id: str, subtotal: Decimal, package_amount: Decimal | None = None) -> tuple[dict, Decimal]:
        promo = self.repository.find_by_code(code)
        if not promo: raise AppException("Promo code was not found.", 400)
        today = date.today()
        if not promo.get("is_active") or date.fromisoformat(str(promo["start_date"])) > today or date.fromisoformat(str(promo["end_date"])) < today: raise AppException("This promo code is not active.", 400)
        if promo.get("usage_limit") is not None and int(promo.get("used_count", 0)) >= int(promo["usage_limit"]): raise AppException("This promo code has reached its usage limit.", 400)
        applicable = promo.get("applicable_package_ids") or []
        if applicable and package_id not in applicable: raise AppException("This promo is not applicable to the selected package.", 400)
        if promo.get("minimum_order_amount") is not None and subtotal < Decimal(str(promo["minimum_order_amount"])): raise AppException("This order does not meet the promo minimum amount.", 400)
        discount_base = subtotal if promo.get("discount_applies_to", "package") == "order" else (package_amount or subtotal)
        value = Decimal(str(promo["discount_value"])); discount = value if promo["discount_type"] == "fixed" else discount_base * value / 100
        if promo.get("discount_cap") is not None:
            discount = min(discount, Decimal(str(promo["discount_cap"])))
        return promo, min(subtotal, discount).quantize(Decimal(".01"))
