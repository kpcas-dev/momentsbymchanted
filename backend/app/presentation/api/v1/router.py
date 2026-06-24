from fastapi import APIRouter
from app.presentation.api.v1.routes import auth, bills, dashboard, orders, packages, pos, promos, reports, resources, shifts, turnovers, uploads, users

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(pos.router)
api_router.include_router(orders.router)
api_router.include_router(shifts.router)
api_router.include_router(turnovers.router)
api_router.include_router(promos.router)
api_router.include_router(uploads.router)
api_router.include_router(bills.router)
api_router.include_router(packages.router)
api_router.include_router(reports.router)
api_router.include_router(users.router)
api_router.include_router(resources.router)
