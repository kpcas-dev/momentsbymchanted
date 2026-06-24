from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, UploadFile
from app.core.exceptions import AppException
from app.core.response import success
from app.infrastructure.database.supabase_client import get_supabase
from app.core.config import get_settings
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/uploads", tags=["Uploads"])
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_PROOF_SIZE = 5 * 1024 * 1024


async def upload_image(file: UploadFile, bucket: str, folder: str) -> dict:
    if file.content_type not in ALLOWED_IMAGE_TYPES: raise AppException("Upload a JPG, PNG, or WebP image.", 422)
    contents = await file.read()
    if not contents or len(contents) > MAX_PROOF_SIZE: raise AppException("Image must be between 1 byte and 5 MB.", 422)
    client = get_supabase()
    if not client: raise AppException("Storage is not configured.", 500)
    extension = Path(file.filename or "image.jpg").suffix.lower() or ".jpg"
    path = f"{folder}/{uuid4()}{extension}"
    try:
        client.storage.from_(bucket).upload(path, contents, {"content-type": file.content_type, "upsert": "false"})
        return {"url": client.storage.from_(bucket).get_public_url(path), "path": path}
    except Exception as exc:
        raise AppException("Could not upload the image. Ensure the configured storage bucket exists.", 500) from exc


@router.post("/payment-proof", status_code=201)
async def upload_payment_proof(file: UploadFile = File(...), _: dict = Depends(require_roles("admin", "manager", "cashier"))):
    uploaded = await upload_image(file, get_settings().payment_proof_bucket, "proofs")
    return success(uploaded, "Proof image uploaded successfully.", 201)


@router.post("/package-image", status_code=201)
async def upload_package_image(file: UploadFile = File(...), _: dict = Depends(require_roles("admin", "manager"))):
    uploaded = await upload_image(file, get_settings().payment_proof_bucket, "packages")
    return success(uploaded, "Package image uploaded successfully.", 201)


@router.post("/payment-method-logo", status_code=201)
async def upload_payment_method_logo(file: UploadFile = File(...), _: dict = Depends(require_roles("admin", "manager"))):
    uploaded = await upload_image(file, get_settings().payment_proof_bucket, "payment-methods")
    return success(uploaded, "Payment method logo uploaded successfully.", 201)
