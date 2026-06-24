from calendar import monthrange
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from app.application.dto.bills import CreateBillInput


class BillService:
    def create_bill_payload(self, payload: CreateBillInput, actor_id: str) -> dict:
        total = payload.total_amount.quantize(Decimal(".01"))
        base, remainder = divmod(total, payload.installments)
        due = payload.first_due_date
        schedules = []
        for number in range(1, payload.installments + 1):
            amount = base + (remainder if number == payload.installments else Decimal("0"))
            schedules.append({"installment_number": number, "due_date": due.isoformat(), "amount_due": str(amount.quantize(Decimal(".01"), ROUND_HALF_UP)), "amount_paid": "0", "remaining_amount": str(amount.quantize(Decimal(".01"), ROUND_HALF_UP)), "status": "unpaid"})
            due = self._add_month(due)
        return {"bill_title": payload.bill_title, "supplier_name": payload.supplier_name, "description": payload.description, "original_amount": str(payload.original_amount), "has_interest": payload.has_interest, "interest_type": payload.interest_type, "interest_amount": str(payload.interest_amount), "total_amount": str(total), "installments": payload.installments, "start_date": payload.start_date.isoformat(), "due_date": schedules[-1]["due_date"], "status": "unpaid", "notes": payload.notes, "created_by": actor_id, "installment_schedule": schedules}

    @staticmethod
    def _add_month(value: date) -> date:
        month = value.month % 12 + 1; year = value.year + (value.month // 12)
        return date(year, month, min(value.day, monthrange(year, month)[1]))
