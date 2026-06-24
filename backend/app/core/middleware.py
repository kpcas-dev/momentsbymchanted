import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.core.exceptions import AppException


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppException)
    async def app_exception_handler(_: Request, exc: AppException):
        return JSONResponse(status_code=exc.status_code, content={"success": False, "status_code": exc.status_code, "message": exc.message, "errors": exc.errors})

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError):
        return JSONResponse(status_code=422, content={"success": False, "status_code": 422, "message": "Validation failed.", "errors": exc.errors()})

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception):
        logging.exception("Unhandled application error", exc_info=exc)
        return JSONResponse(status_code=500, content={"success": False, "status_code": 500, "message": "An unexpected server error occurred.", "errors": []})
