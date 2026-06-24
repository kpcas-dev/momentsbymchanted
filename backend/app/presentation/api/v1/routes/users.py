from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, EmailStr, Field

from app.core.exceptions import AppException, ConflictError, ForbiddenError, NotFoundError
from app.core.response import success
from app.infrastructure.database.supabase_client import get_supabase
from app.presentation.dependencies import require_roles
from app.shared.pagination import pagination_meta

router = APIRouter(prefix="/users", tags=["Users"])

RoleName = Literal["admin", "manager", "cashier"]


class CreateUserPayload(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: RoleName
    contact_number: str | None = Field(default=None, max_length=40)


class UpdateUserPayload(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: RoleName | None = None
    contact_number: str | None = Field(default=None, max_length=40)
    is_active: bool | None = None


def role_id_for(client, role: RoleName) -> str:
    role_record = client.table("roles").select("id").eq("name", role).single().execute().data
    if not role_record:
        raise AppException("The requested staff role is not configured.", 400)
    return role_record["id"]


def with_role_name(record: dict) -> dict:
    role_relation = record.pop("roles", None)
    if isinstance(role_relation, list):
        role_relation = role_relation[0] if role_relation else None
    record["role"] = (role_relation or {}).get("name", "Unassigned")
    return record


@router.get("")
def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    _: dict = Depends(require_roles("admin")),
):
    client = get_supabase()
    if not client:
        raise AppException("User management requires a configured database.", 500)
    result = (
        client.table("users")
        .select("id,full_name,email,contact_number,is_active,created_at,role_id,roles(name)", count="exact")
        .is_("deleted_at", "null")
        .order("full_name")
        .range((page - 1) * page_size, page * page_size - 1)
        .execute()
    )
    users = [with_role_name(record) for record in (result.data or [])]
    return success(users, "Users fetched successfully.", pagination=pagination_meta(page, page_size, result.count or 0))


@router.post("", status_code=201)
def create_user(payload: CreateUserPayload, _: dict = Depends(require_roles("admin"))):
    client = get_supabase()
    if not client:
        raise AppException("User management requires a configured database.", 500)
    try:
        auth_user = client.auth.admin.create_user(
            {"email": str(payload.email), "password": payload.password, "email_confirm": True}
        ).user
        profile = {
            "id": str(auth_user.id),
            "full_name": payload.full_name,
            "email": str(payload.email),
            "contact_number": payload.contact_number,
            "role_id": role_id_for(client, payload.role),
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        saved = client.table("users").insert(profile).execute().data[0]
        saved["role"] = payload.role
        return success(saved, "User created successfully.", 201)
    except Exception as exc:
        message = str(exc).lower()
        if "already" in message or "duplicate" in message or "exists" in message:
            raise ConflictError("A user with this email already exists.") from exc
        raise AppException("Could not create this user.", 500) from exc


@router.patch("/{user_id}")
def update_user(user_id: str, payload: UpdateUserPayload, _: dict = Depends(require_roles("admin"))):
    client = get_supabase()
    if not client:
        raise AppException("User management requires a configured database.", 500)
    values = payload.model_dump(exclude_unset=True)
    if "role" in values:
        values["role_id"] = role_id_for(client, values.pop("role"))
    if not values:
        raise AppException("Provide at least one value to update.", 400)
    values["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = client.table("users").update(values).eq("id", user_id).is_("deleted_at", "null").execute()
    if not result.data:
        raise NotFoundError("User not found.")
    saved = result.data[0]
    saved["role"] = payload.role or "Updated"
    return success(saved, "User updated successfully.")
