from decimal import Decimal
from pydantic import BaseModel, Field, model_validator


class PaymentInput(BaseModel):
    payment_method_id: str
    payment_method_type: str
    amount: Decimal = Field(gt=0)
    sender_account_number: str | None = None
    proof_of_payment_url: str | None = None
    proof_of_payment_path: str | None = None
    payment_provider: str | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def require_non_cash_details(self):
        if self.payment_method_type != "cash" and not self.sender_account_number:
            raise ValueError("Non-cash payments require the sender account.")
        return self


class AddOnInput(BaseModel):
    addon_id: str
    quantity: int = Field(default=1, ge=1)


class CreateOrderInput(BaseModel):
    package_id: str
    package_name: str | None = None
    package_amount: Decimal = Field(gt=0)
    subtotal: Decimal = Field(ge=0)
    total_amount: Decimal = Field(gt=0)
    discount_amount: Decimal = Field(default=Decimal("0"), ge=0)
    promo_code: str | None = None
    customer_id: str | None = None
    add_on_ids: list[str] = []
    add_on_items: list[AddOnInput] = []
    payments: list[PaymentInput] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_paid_amount(self):
        paid = sum((payment.amount for payment in self.payments), Decimal("0"))
        cash_paid = sum((payment.amount for payment in self.payments if payment.payment_method_type == "cash"), Decimal("0"))
        if paid < self.total_amount:
            raise ValueError("POS orders must be fully paid before they are completed.")
        if paid > self.total_amount and cash_paid < paid - self.total_amount:
            raise ValueError("Only cash payments may cover change.")
        return self


class OpenShiftInput(BaseModel):
    starting_cash: Decimal = Field(ge=0)
    opening_remarks: str | None = Field(default=None, max_length=500)


class CloseShiftInput(BaseModel):
    actual_ending_cash: Decimal = Field(ge=0)
    cashier_remarks: str | None = Field(default=None, max_length=500)


class ApproveTurnoverInput(BaseModel):
    approved: bool
    manager_remarks: str | None = Field(default=None, max_length=500)
