from datetime import datetime, timezone
from decimal import Decimal
from app.application.dto.finance import ApproveTurnoverInput, CloseShiftInput, OpenShiftInput
from app.core.exceptions import AppException, ConflictError, ForbiddenError, NotFoundError
from app.domain.entities.finance import ShiftCashSummary
from app.domain.repositories.finance import ShiftRepository


class ShiftService:
    def __init__(self, repository: ShiftRepository): self.repository = repository

    def open_shift(self, cashier_id: str, payload: OpenShiftInput) -> dict:
        if self.repository.active_for_cashier(cashier_id):
            raise ConflictError("A cashier may only have one active shift at a time.")
        return self.repository.create({"cashier_id": cashier_id, "starting_cash": str(payload.starting_cash), "opening_remarks": payload.opening_remarks, "status": "open", "start_date_time": datetime.now(timezone.utc).isoformat()})

    def active_shift(self, cashier_id: str) -> dict | None:
        return self.repository.active_for_cashier(cashier_id)

    def active_summary(self, cashier_id: str) -> dict | None:
        shift = self.repository.active_for_cashier(cashier_id)
        if not shift: return None
        starting, cash_sales, cash_expenses = self.repository.cash_summary(shift["id"])
        summary = ShiftCashSummary(starting, cash_sales, cash_expenses)
        return {"shift": shift, "starting_cash": str(starting), "cash_sales": str(cash_sales), "cash_expenses": str(cash_expenses), "expected_ending_cash": str(summary.expected_ending_cash), "payment_method_balances": self.repository.payment_method_balances(shift["id"])}

    def close_shift(self, cashier_id: str, shift_id: str, payload: CloseShiftInput) -> dict:
        shift = self.repository.active_for_cashier(cashier_id)
        if not shift or shift["id"] != shift_id: raise NotFoundError("Open shift not found for this cashier.")
        starting, cash_sales, cash_expenses = self.repository.cash_summary(shift_id)
        summary = ShiftCashSummary(starting, cash_sales, cash_expenses)
        difference, kind = summary.difference(payload.actual_ending_cash)
        turnover = {"shift_id": shift_id, "cashier_id": cashier_id, "starting_cash": str(starting), "total_cash_sales": str(cash_sales), "total_cash_expenses": str(cash_expenses), "expected_ending_cash": str(summary.expected_ending_cash), "actual_ending_cash": str(payload.actual_ending_cash), "difference_amount": str(difference), "difference_type": kind, "cashier_remarks": payload.cashier_remarks, "approval_status": "pending"}
        closed = self.repository.close(shift_id, {"status": "closed", "end_date_time": datetime.now(timezone.utc).isoformat(), "closing_remarks": payload.cashier_remarks})
        if not closed: raise AppException("Shift could not be closed.", 400)
        return {"shift": closed, "turnover": self.repository.create_turnover(turnover)}

    def approve_turnover(self, manager_id: str, manager_role: str, turnover: dict, payload: ApproveTurnoverInput) -> dict:
        if manager_role not in {"admin", "manager"}: raise ForbiddenError()
        if turnover["cashier_id"] == manager_id: raise ForbiddenError("Cashiers cannot approve their own turnover.")
        if turnover.get("approval_status") != "pending": raise ConflictError("Only pending turnovers may be reviewed.")
        reviewed = self.repository.review_turnover(turnover["id"], {"manager_id": manager_id, "manager_remarks": payload.manager_remarks, "approval_status": "approved" if payload.approved else "rejected", "approved_at": datetime.now(timezone.utc).isoformat()})
        if not reviewed: raise ConflictError("This turnover has already been reviewed.")
        self.repository.set_shift_status(turnover["shift_id"], "approved" if payload.approved else "rejected")
        if payload.approved:
            self.repository.delete_verified_payment_proofs(turnover["shift_id"])
        return reviewed
