from fastapi import APIRouter, Depends
from app.application.dto.finance import CloseShiftInput, OpenShiftInput
from app.application.services.shift_service import ShiftService
from app.core.response import success
from app.infrastructure.repositories.supabase_finance_repository import SupabaseShiftRepository
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/shifts", tags=["Shifts and Turnovers"])


@router.post("/open", status_code=201)
def open_shift(payload: OpenShiftInput, user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    return success(ShiftService(SupabaseShiftRepository()).open_shift(user["id"], payload), "Shift opened successfully.", 201)


@router.get("/current")
def current_shift(user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    return success(ShiftService(SupabaseShiftRepository()).active_shift(user["id"]), "Active store status fetched successfully.")


@router.get("/current/summary")
def current_shift_summary(user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    return success(ShiftService(SupabaseShiftRepository()).active_summary(user["id"]), "Store cash summary fetched successfully.")


@router.post("/{shift_id}/close")
def close_shift(shift_id: str, payload: CloseShiftInput, user: dict = Depends(require_roles("admin", "manager", "cashier"))):
    return success(ShiftService(SupabaseShiftRepository()).close_shift(user["id"], shift_id, payload), "Shift closed and turnover submitted.")
