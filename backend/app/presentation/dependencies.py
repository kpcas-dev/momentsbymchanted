from typing import Annotated
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.exceptions import AppException, ForbiddenError
from app.core.security import decode_access_token
from app.infrastructure.database.supabase_client import get_supabase, get_supabase_auth

bearer_scheme = HTTPBearer(auto_error=False)


def current_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)]) -> dict:
    if credentials is None:
        raise AppException("Authentication is required.", 401)
    token = credentials.credentials
    try:
        payload = decode_access_token(token)
        return {"id": payload["sub"], "role": payload.get("role", "cashier")}
    except AppException:
        auth_client, database_client = get_supabase_auth(), get_supabase()
        if not auth_client or not database_client:
            raise
        try:
            auth_user = auth_client.auth.get_user(token).user
            profile = database_client.table("users").select("id,full_name,email,is_active,roles(name)").eq("id", auth_user.id).single().execute().data
            if not profile or not profile.get("is_active", True):
                raise AppException("This user account is inactive or has no staff profile.", 403)
            role = (profile.get("roles") or {}).get("name", "cashier")
            return {"id": profile["id"], "role": role, "full_name": profile.get("full_name"), "email": profile.get("email")}
        except AppException:
            raise
        except Exception as exc:
            raise AppException("Invalid or expired authentication token.", 401) from exc


def require_roles(*roles: str):
    def dependency(user: Annotated[dict, Depends(current_user)]) -> dict:
        if user["role"] not in roles: raise ForbiddenError()
        return user
    return dependency
