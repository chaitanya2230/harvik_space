"""Main FastAPI application entry point."""

import json
import structlog
from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi import WebSocketDisconnect

from app.config import settings
from app.auth import include_auth_routes
from app.routes.users import router as users_router
from app.routes.meetings import router as meetings_router
from app.routes.conversations import router as conversations_router
from app.routes.messages import router as messages_router
from app.websocket import manager, get_ws_current_user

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

# Include meeting routes (Phase 3)
app.include_router(meetings_router)

# Include conversation routes (Phase 4)
app.include_router(conversations_router)

# Include message routes (Phase 4)
app.include_router(messages_router)


# WebSocket endpoint for real-time chat (Phase 4)
@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket, token: str | None = None):
    """WebSocket endpoint for real-time chat messages.

    Clients connect with a JWT token as a query parameter:
    ws://localhost:8000/ws/chat?token=<jwt>
    """
    user_id = await get_ws_current_user(websocket, token)
    await manager.connect(websocket, user_id)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                conversation_id = message.get("conversation_id")
                if conversation_id:
                    manager.subscribe_to_conversation(conversation_id, user_id)
                # Echo back acknowledgment
                await websocket.send_json({"status": "received", "conversation_id": conversation_id})
            except Exception:
                await websocket.send_json({"error": "Invalid message format"})
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)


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