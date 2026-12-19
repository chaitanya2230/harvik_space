"""Main FastAPI application entry point."""

import structlog
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.auth import include_auth_routes
from app.routes.users import router as users_router

# Structured logging setup
structlog.configure(
    processors=[
        structlog.processors.JSONRenderer()
    ]
)

logger = structlog.get_logger()

# Create FastAPI app
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
)


# CORS middleware - configured via environment variables
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)


# Include authentication routes
include_auth_routes(app)

# Include user management routes
app.include_router(users_router)


@app.get(
    "/health/",
    summary="Health check endpoint",
    description="Basic health check to verify the API is running.",
    tags=["health"],
)
async def health_check() -> dict[str, str]:
    """Basic health check."""
    return {"status": "ok", "service": settings.app_name}


@app.get(
    "/health/db",
    summary="Database connectivity health check",
    description="Verify database connectivity.",
    tags=["health"],
)
async def database_health_check() -> dict[str, str]:
    """Check database connectivity.

    Returns:
        dict with status information.
    """
    from sqlalchemy import inspect, text
    from app.database import engine

    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "postgresql"}
    except Exception as e:
        logger.error("Database health check failed")
        raise HTTPException(status_code=503, detail="Database unavailable")


@app.get(
    "/health/redis",
    summary="Redis connectivity health check",
    description="Verify Redis connectivity.",
    tags=["health"],
)
async def redis_health_check() -> dict[str, str]:
    """Check Redis connectivity.

    Returns:
        dict with status information.
    """
    import redis

    try:
        r = redis.Redis(
            host=settings.redis_host,
            port=settings.redis_port,
            password=settings.redis_password,
            decode_responses=True,
        )
        r.ping()
        return {"status": "healthy", "cache": "redis"}
    except Exception as e:
        logger.error("Redis health check failed")
        raise HTTPException(status_code=503, detail="Redis unavailable")


# Placeholder for API v1 routes
@app.get(
    "/api/v1/test",
    summary="Test API endpoint",
    description="A simple test endpoint under /api/v1.",
    tags=["api v1"],
)
async def api_test() -> dict[str, str]:
    """Test API endpoint."""
    return {"message": "API v1 is working", "version": settings.app_version}


# Catch-all for unhandled routes
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Handle HTTP exceptions with structured logging."""
    logger.warning(
        "HTTP exception raised",
        status_code=exc.status_code,
        detail=exc.detail,
        path=request.url.path,
    )
    return {
        "error": exc.detail,
        "status_code": exc.status_code,
        "path": str(request.url),
    }


# Root endpoint
@app.get(
    "/",
    summary="Root endpoint",
    description="Return basic application information.",
    tags=["root"],
)
async def root() -> dict[str, str]:
    """Root endpoint."""
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
    }