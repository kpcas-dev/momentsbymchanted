from fastapi import APIRouter, Depends
from app.core.config import get_settings
from app.core.exceptions import AppException
from app.core.response import success
from app.core.security import create_access_token
from app.infrastructure.database.supabase_client import get_supabase, get_supabase_auth
from app.presentation.dependencies import current_user
from app.presentation.schemas.auth import LoginRequest

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login")
def login(payload: LoginRequest):
    auth_client = get_supabase_auth()
    if auth_client:
        try:
            session = auth_client.auth.sign_in_with_password({"email": payload.email, "password": payload.password})
            if not session.user: raise ValueError("No user")
            # Profiles should be backed by public.users in production; default cashier is deliberately least privilege.
            profile = get_supabase().table("users").select("id,full_name,email,is_active,roles(name)").eq("id", session.user.id).single().execute().data
            if not profile.get("is_active", True): raise AppException("This user account is inactive.", 403)
            profile["role"] = (profile.pop("roles", None) or {}).get("name", "cashier")
            return success({"access_token": create_access_token(profile["id"], profile["role"]), "token_type": "bearer", "user": profile}, "Login successful.")
        except AppException: raise
        except Exception as exc: raise AppException("Invalid email or password.", 401) from exc
    if get_settings().app_env == "production": raise AppException("Authentication service is not configured.", 500)
    role = "admin" if payload.email.startswith("admin") else "manager" if payload.email.startswith("manager") else "cashier"
    user = {"id": f"local-{role}", "email": payload.email, "full_name": role.title() + " User", "role": role, "is_active": True}
    return success({"access_token": create_access_token(user["id"], role), "token_type": "bearer", "user": user}, "Development login successful.")


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return success(user)
