from abc import ABC, abstractmethod
from typing import Any


class Repository(ABC):
    @abstractmethod
    def find_by_id(self, resource_id: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def list(self, *, page: int = 1, page_size: int = 10, filters: dict[str, Any] | None = None) -> tuple[list[dict[str, Any]], int]: ...

    @abstractmethod
    def create(self, values: dict[str, Any]) -> dict[str, Any]: ...

    @abstractmethod
    def update(self, resource_id: str, values: dict[str, Any]) -> dict[str, Any] | None: ...
