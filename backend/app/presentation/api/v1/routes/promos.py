from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends
from app.core.exceptions import AppException, NotFoundError
from pydantic import BaseModel, Field, model_validator
from app.application.services.promo_service import PromoService
from app.core.response import success
from app.infrastructure.repositories.supabase_promo_repository import SupabasePromoRepository
from app.presentation.dependencies import require_roles
from app.shared.pagination import pagination_meta
from app.infrastructure.repositories.supabase_repository import SupabaseRepository

router = APIRouter(prefix="/promos", tags=["Promos"])


class PromoPayload(BaseModel):
    code: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_-]+$")
    promo_name: str = Field(min_length=3, max_length=120)
    description: str | None = None
    discount_type: str
    discount_value: Decimal = Field(gt=0)
    discount_cap: Decimal | None = Field(default=None, gt=0)
    discount_applies_to: str = "package"
    start_date: date
    end_date: date
    usage_limit: int | None = Field(default=None, gt=0)
    applicable_package_ids: list[str] = []
    minimum_order_amount: Decimal | None = Field(default=None, ge=0)
    is_active: bool = True

    @model_validator(mode="after")
    def valid_dates_and_discount(self):
        if self.discount_type not in {"fixed", "percentage"}: raise ValueError("Discount type must be fixed or percentage.")
        if self.end_date < self.start_date: raise ValueError("End date must not be before start date.")
        if self.discount_type == "percentage" and self.discount_value > 100: raise ValueError("Percentage discount cannot exceed 100.")
        if self.discount_type == "fixed" and self.discount_cap is not None: raise ValueError("A discount cap is only available for percentage promos.")
        if self.discount_applies_to not in {"package", "order"}: raise ValueError("Discount scope must be package or order.")
        return self


class PromoValidationRequest(BaseModel):
    code: str
    package_id: str
    subtotal: Decimal = Field(gt=0)
    package_amount: Decimal = Field(gt=0)


class PromoStatusPayload(BaseModel):
    is_active: bool


@router.get("")
def list_promos(page: int = 1, page_size: int = 100, _: dict = Depends(require_roles("admin",))):
    values, total = SupabaseRepository("promos").list(page=page, page_size=page_size)
    return success(values, "Promos fetched successfully.", pagination=pagination_meta(page, page_size, total))


@router.post("", status_code=201)
def create_promo(payload: PromoPayload, _: dict = Depends(require_roles("admin",))):
    values = payload.model_dump(mode="json"); values["code"] = values["code"].upper(); values["used_count"] = 0
    try:
        return success(SupabasePromoRepository().create(values), "Promo created successfully.", 201)
    except Exception as exc:
        if "discount_cap" in str(exc):
            raise AppException("Promo caps need the database update in docs/011-promo-discount-cap.sql before they can be saved.", 400) from exc
        if "discount_applies_to" in str(exc):
            raise AppException("Voucher scope needs the database update in docs/012-promo-discount-scope.sql before it can be saved.", 400) from exc
        raise


@router.patch("/{promo_id}")
def update_promo(promo_id: str, payload: PromoPayload, _: dict = Depends(require_roles("admin",))):
    values = payload.model_dump(mode="json")
    values["code"] = values["code"].upper()
    try:
        record = SupabaseRepository("promos", supports_updated_at=False).update(promo_id, values)
    except Exception as exc:
        if "discount_cap" in str(exc):
            raise AppException("Promo caps need the database update in docs/011-promo-discount-cap.sql before they can be saved.", 400) from exc
        if "discount_applies_to" in str(exc):
            raise AppException("Voucher scope needs the database update in docs/012-promo-discount-scope.sql before it can be saved.", 400) from exc
        raise
    if not record:
        raise NotFoundError()
    return success(record, "Promo updated successfully.")


@router.patch("/{promo_id}/status")
def update_promo_status(promo_id: str, payload: PromoStatusPayload, _: dict = Depends(require_roles("admin",))):
    record = SupabaseRepository("promos", supports_updated_at=False).update(promo_id, {"is_active": payload.is_active})
    if not record:
        raise NotFoundError()
    return success(record, "Promo status updated successfully.")


@router.delete("/{promo_id}", status_code=204)
def delete_promo(promo_id: str, user: dict = Depends(require_roles("admin",))):
    if not SupabaseRepository("promos", supports_updated_at=False).soft_delete(promo_id, user["id"]):
        raise NotFoundError()
    return None


@router.post("/validate")
def validate_promo(payload: PromoValidationRequest, _: dict = Depends(require_roles("admin", "manager", "cashier"))):
    promo, discount = PromoService(SupabasePromoRepository()).calculate(payload.code, payload.package_id, payload.subtotal, payload.package_amount)
    return success({"code": promo["code"], "discount_amount": str(discount), "final_amount": str(payload.subtotal - discount)}, "Promo applied successfully.")
