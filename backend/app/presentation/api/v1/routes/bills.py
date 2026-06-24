from fastapi import APIRouter, Depends
from app.application.dto.bills import CreateBillInput
from app.application.services.bill_service import BillService
from app.core.response import success
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/bills", tags=["Bills Payable"])


@router.post("/preview-schedule")
def preview_schedule(payload: CreateBillInput, user: dict = Depends(require_roles("admin", "manager"))):
    return success(BillService().create_bill_payload(payload, user["id"]), "Installment schedule generated.")
