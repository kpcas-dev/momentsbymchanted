from abc import ABC, abstractmethod
from decimal import Decimal
from typing import Any


class ShiftRepository(ABC):
    @abstractmethod
    def active_for_cashier(self, cashier_id: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def create(self, values: dict[str, Any]) -> dict[str, Any]: ...

    @abstractmethod
    def close(self, shift_id: str, values: dict[str, Any]) -> dict[str, Any] | None: ...

    @abstractmethod
    def create_turnover(self, values: dict[str, Any]) -> dict[str, Any]: ...

    @abstractmethod
    def cash_summary(self, shift_id: str) -> tuple[Decimal, Decimal, Decimal]: ...

    @abstractmethod
    def find_turnover(self, turnover_id: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def pending_turnovers(self) -> list[dict[str, Any]]: ...

    @abstractmethod
    def review_turnover(self, turnover_id: str, values: dict[str, Any]) -> dict[str, Any] | None: ...

    @abstractmethod
    def set_shift_status(self, shift_id: str, status: str) -> None: ...

    @abstractmethod
    def payment_method_balances(self, shift_id: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def delete_verified_payment_proofs(self, shift_id: str) -> None: ...


class FinancialRepository(ABC):
    @abstractmethod
    def next_order_number(self) -> str: ...

    @abstractmethod
    def create_order_with_payments(self, order: dict[str, Any], payments: list[dict[str, Any]]) -> dict[str, Any]: ...

    @abstractmethod
    def find_payment_reference(self, reference_number: str) -> dict[str, Any] | None: ...
