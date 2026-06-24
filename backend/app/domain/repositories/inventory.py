from abc import ABC, abstractmethod
from typing import Any


class PackageInventoryRepository(ABC):
    @abstractmethod
    def requirements_for_package(self, package_id: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def replace_requirements(self, package_id: str, requirements: list[dict[str, Any]]) -> list[dict[str, Any]]: ...

    @abstractmethod
    def consume_for_order(self, package_id: str, order_id: str, actor_id: str) -> None: ...
