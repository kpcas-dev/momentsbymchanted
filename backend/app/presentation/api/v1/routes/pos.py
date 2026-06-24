from fastapi import APIRouter, Depends
from app.application.dto.finance import CreateOrderInput
from app.application.services.pos_service import PosService
from app.core.response import success
from app.core.exceptions import AppException
from app.infrastructure.repositories.supabase_finance_repository import SupabaseFinancialRepository, SupabaseShiftRepository
from app.infrastructure.repositories.supabase_inventory_repository import SupabasePackageInventoryRepository
from app.infrastructure.repositories.supabase_promo_repository import SupabasePromoRepository
from app.presentation.dependencies import current_user, require_roles

router = APIRouter(prefix="/pos", tags=["POS"])


@router.post("/orders", status_code=201)
def create_pos_order(payload: CreateOrderInput, user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    try:
        result = PosService(SupabaseShiftRepository(), SupabaseFinancialRepository(), SupabasePackageInventoryRepository(), SupabasePromoRepository()).create_order(user["id"], payload)
        return success(result, "POS order created successfully.", 201)
    except AppException:
        raise
    except Exception as exc:
        raise AppException(f"Could not complete POS payment: {exc}", 500) from exc
