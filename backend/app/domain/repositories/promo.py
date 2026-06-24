from abc import ABC, abstractmethod
from typing import Any


class PromoRepository(ABC):
    @abstractmethod
    def find_by_code(self, code: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def create(self, values: dict[str, Any]) -> dict[str, Any]: ...

    @abstractmethod
    def record_usage(self, promo_id: str, order_id: str, discount_amount: str, user_id: str) -> None: ...
