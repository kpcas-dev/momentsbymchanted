from fastapi import APIRouter, Depends
from app.core.response import success
from app.presentation.dependencies import require_roles

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("")
def reports_overview(_: dict = Depends(require_roles("admin", "manager"))):
    """A stable report landing response; aggregate reports are built from financial records, not a reports table."""
    return success([], "Report workspace loaded successfully.", pagination={"page": 1, "page_size": 10, "total_items": 0, "total_pages": 0})
