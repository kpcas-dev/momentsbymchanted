from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.middleware import register_exception_handlers
from app.core.response import success
from app.presentation.api.v1.router import api_router

settings = get_settings()
app = FastAPI(title="Moments by Mchanted API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
register_exception_handlers(app)
app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health", tags=["Health"])
def health_check(): return success({"service": "moments-api", "environment": settings.app_env}, "Service is healthy.")
