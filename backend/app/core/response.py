from typing import Any
from fastapi.responses import JSONResponse


def success(data: Any = None, message: str = "Request completed successfully.", status_code: int = 200, pagination: dict | None = None) -> JSONResponse:
    body: dict[str, Any] = {"success": True, "status_code": status_code, "message": message, "data": data}
    if pagination is not None:
        body["pagination"] = pagination
    return JSONResponse(status_code=status_code, content=body)


def no_content() -> JSONResponse:
    return JSONResponse(status_code=204, content=None)
