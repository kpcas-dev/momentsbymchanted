from datetime import datetime, timedelta, timezone
from jose import JWTError, jwt
from app.core.config import get_settings
from app.core.exceptions import AppException


def create_access_token(subject: str, role: str) -> str:
    settings = get_settings()
    payload = {"sub": subject, "role": role, "exp": datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)}
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError as exc:
        raise AppException("Invalid or expired authentication token.", 401) from exc
