from dataclasses import dataclass
from decimal import Decimal
from typing import Literal


@dataclass(frozen=True)
class PaymentAllocation:
    method_type: str
    amount: Decimal


@dataclass(frozen=True)
class ShiftCashSummary:
    starting_cash: Decimal
    cash_sales: Decimal
    cash_expenses: Decimal

    @property
    def expected_ending_cash(self) -> Decimal:
        return self.starting_cash + self.cash_sales - self.cash_expenses

    def difference(self, actual_cash: Decimal) -> tuple[Decimal, Literal["exact", "shortage", "overage"]]:
        amount = actual_cash - self.expected_ending_cash
        return amount, "exact" if amount == 0 else "shortage" if amount < 0 else "overage"
