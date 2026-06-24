from fastapi import APIRouter, Depends
from app.application.dto.finance import ApproveTurnoverInput
from app.application.services.shift_service import ShiftService
from app.core.exceptions import NotFoundError
from app.core.response import success
from app.infrastructure.repositories.supabase_finance_repository import SupabaseShiftRepository
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/turnovers", tags=["Turnover Approval"])


@router.get("/pending")
def pending_turnovers(_: dict = Depends(require_roles("admin", "manager"))):
    return success(SupabaseShiftRepository().pending_turnovers(), "Pending turnovers fetched successfully.")


@router.post("/{turnover_id}/review")
def review_turnover(turnover_id: str, payload: ApproveTurnoverInput, user: dict = Depends(require_roles("admin", "manager"))):
    repository = SupabaseShiftRepository()
    turnover = repository.find_turnover(turnover_id)
    if not turnover: raise NotFoundError("Turnover not found.")
    return success(ShiftService(repository).approve_turnover(user["id"], user["role"], turnover, payload), "Turnover reviewed successfully.")
