from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field, model_validator


class CreateBillInput(BaseModel):
    bill_title: str = Field(min_length=2, max_length=120)
    supplier_name: str = Field(min_length=2, max_length=120)
    original_amount: Decimal = Field(gt=0)
    has_interest: bool = False
    interest_type: str | None = None
    interest_amount: Decimal = Field(default=Decimal("0"), ge=0)
    installments: int = Field(default=1, ge=1, le=120)
    start_date: date
    first_due_date: date
    description: str | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def validate_interest(self):
        if self.has_interest and self.interest_type not in {"fixed", "percentage"}:
            raise ValueError("Interest type must be fixed or percentage when interest is enabled.")
        return self

    @property
    def total_amount(self) -> Decimal:
        if not self.has_interest: return self.original_amount
        return self.original_amount + (self.interest_amount if self.interest_type == "fixed" else self.original_amount * self.interest_amount / 100)
