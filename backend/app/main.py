"""Main FastAPI application entry point."""

import asyncio
import json
from contextlib import asynccontextmanager

import anyio
import structlog
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.auth import include_auth_routes
from app.config import settings
from app.database import SessionLocal, engine
from app.redis_client import get_redis_client
from app.routes.audit import router as audit_router
from app.routes.conversations import router as conversations_router
from app.routes.files import router as files_router
from app.routes.invitations import router as invitations_router
from app.routes.meetings import router as meetings_router
from app.routes.messages import router as messages_router
from app.routes.notifications import router as notifications_router
from app.routes.users import router as users_router
from app.services import conversation_service
from app.websocket import get_ws_current_user, is_ws_session_active, manager, redis_pubsub_listener

structlog.configure(
    processors=[
        structlog.processors.JSONRenderer(),
    ]
)

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Validate runtime secrets, warm up shared clients, and manage Redis Pub/Sub."""
    anyio.to_thread.current_default_thread_limiter().total_tokens = 120
    settings.validate_production_secrets()
    if not settings.debug and settings.secret_key in (
        "change-me-secret-key",
        "dev-only-secret-key-change-me-32-chars-min",
    ):
        logger.warning("Insecure default SECRET_KEY detected while DEBUG=false")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        logger.warning("Database warmup check failed", error=str(exc))
    try:
        get_redis_client(verify_ping=True)
    except Exception as exc:
        logger.warning("Redis warmup check failed", error=str(exc))
    manager.set_event_loop(asyncio.get_running_loop())
    pubsub_task = asyncio.create_task(redis_pubsub_listener())
    try:
        yield
    finally:
        pubsub_task.cancel()
        try:
            await pubsub_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
    openapi_url="/openapi.json" if settings.debug else None,
    lifespan=lifespan,
)

# CORS middleware - configured via environment variables
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    """Attach defensive HTTP security headers to all responses."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy",
        "camera=(self), microphone=(self), display-capture=(self)",
    )
    if not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'none'; frame-ancestors 'none'",
        )
    if request.url.path in ("/token", "/logout", "/api/meetings/token", "/api/ws/ticket") or request.url.path.startswith(
        "/api/user"
    ):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


# Include routers
include_auth_routes(app)
app.include_router(users_router)
app.include_router(meetings_router)
app.include_router(conversations_router)
app.include_router(messages_router)
app.include_router(invitations_router)
app.include_router(notifications_router)
app.include_router(files_router)
app.include_router(audit_router)


@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket, ticket: str | None = None):
    """WebSocket endpoint for real-time chat messages and notifications using single-use tickets."""
    user_id, jti, iat = await get_ws_current_user(websocket, ticket)
    await manager.connect(websocket, user_id, jti=jti, iat=iat)
    try:
        while True:
            data = await websocket.receive_text()
            if not is_ws_session_active(user_id, jti, iat):
                await websocket.close(code=1008, reason="Session revoked")
                manager.disconnect(websocket, user_id)
                break
            try:
                message = json.loads(data)
            except Exception:
                await websocket.send_json({"error": "Invalid JSON message format"})
                continue

            if not isinstance(message, dict):
                await websocket.send_json({"error": "Invalid message payload"})
                continue

            msg_type = message.get("type", "subscribe")
            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            conversation_id = message.get("conversation_id")
            if conversation_id is not None:
                try:
                    conv_id_int = int(conversation_id)
                except (ValueError, TypeError):
                    await websocket.send_json({"error": "Invalid conversation_id"})
                    continue

                db = SessionLocal()
                try:
                    is_member = conversation_service.is_conversation_member(
                        db, conv_id_int, user_id
                    )
                finally:
                    db.close()

                if not is_member:
                    await websocket.send_json(
                        {"error": "Not authorized for this conversation", "conversation_id": conv_id_int}
                    )
                    continue

                manager.subscribe_to_conversation(conv_id_int, user_id)
                await websocket.send_json({"status": "subscribed", "conversation_id": conv_id_int})
            else:
                await websocket.send_json({"status": "received"})
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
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
    """Check database connectivity."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "postgresql"}
    except Exception:
        logger.error("Database health check failed")
        raise HTTPException(status_code=503, detail="Database unavailable")


@app.get(
    "/health/redis",
    summary="Redis connectivity health check",
    description="Verify Redis connectivity.",
    tags=["health"],
)
async def redis_health_check() -> dict[str, str]:
    """Check Redis connectivity."""
    client = get_redis_client(verify_ping=True)
    if client is None:
        logger.error("Redis health check failed")
        raise HTTPException(status_code=503, detail="Redis unavailable")
    return {"status": "healthy", "cache": "redis"}


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """Handle HTTP exceptions with structured logging and a valid JSONResponse."""
    logger.warning(
        "HTTP exception raised",
        status_code=exc.status_code,
        path=request.url.path,
    )
    return JSONResponse(
        status_code=exc.status_code,
        headers=exc.headers,
        content={
            "detail": exc.detail,
            "error": exc.detail,
            "status_code": exc.status_code,
            "path": request.url.path,
        },
    )


@app.get(
    "/",
    summary="Root endpoint",
    description="Return basic application information.",
    tags=["root"],
)
async def root() -> dict[str, str | None]:
    """Root endpoint."""
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs" if settings.debug else None,
    }
