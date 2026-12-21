"""WebSocket connection manager for real-time chat and notifications."""

import asyncio
import json
import logging
import uuid
from typing import Any, Dict, Optional, Set

from fastapi import WebSocket, WebSocketDisconnect, status

from app.config import settings
from app.database import SessionLocal, User
from app.redis_client import (
    PUBSUB_CHANNEL,
    consume_ws_ticket,
    is_token_revoked,
    publish_ws_event,
)

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages WebSocket connections for real-time chat and notifications."""

    def __init__(self) -> None:
        self.active_connections: Dict[int, Set[WebSocket]] = {}
        self.socket_auth: Dict[WebSocket, dict[str, Any]] = {}
        self.conversation_subscribers: Dict[int, Set[int]] = {}
        self._loop: asyncio.AbstractEventLoop | None = None
        self.instance_id: str = uuid.uuid4().hex

    def set_event_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        """Register the main application event loop for sync-to-async dispatch."""
        self._loop = loop

    def publish_cross_worker(self, event: dict[str, Any]) -> bool:
        """Publish an event to Redis Pub/Sub tagged with this worker's instance ID."""
        tagged = dict(event)
        tagged["origin_instance_id"] = self.instance_id
        return publish_ws_event(tagged)

    async def connect(
        self,
        websocket: WebSocket,
        user_id: int,
        jti: Optional[str] = None,
        iat: Optional[float] = None,
    ) -> None:
        """Accept a WebSocket connection and register it for a user."""
        self._loop = asyncio.get_running_loop()
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        self.socket_auth[websocket] = {"user_id": user_id, "jti": jti, "iat": iat}
        logger.info("WebSocket connected user_id=%s", user_id)

    def disconnect(self, websocket: WebSocket, user_id: int) -> None:
        """Remove a WebSocket connection for a user."""
        self.socket_auth.pop(websocket, None)
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
                for conv_id in list(self.conversation_subscribers.keys()):
                    self.conversation_subscribers[conv_id].discard(user_id)
                    if not self.conversation_subscribers[conv_id]:
                        del self.conversation_subscribers[conv_id]
        logger.info("WebSocket disconnected user_id=%s", user_id)

    async def disconnect_user(
        self,
        user_id: int,
        jti: Optional[str] = None,
        code: int = status.WS_1008_POLICY_VIOLATION,
        reason: str = "Session revoked",
    ) -> None:
        """Close active WebSocket connections for a user (optionally filtered by JWT jti)."""
        connections = list(self.active_connections.get(user_id, set()))
        for connection in connections:
            auth_meta = self.socket_auth.get(connection, {})
            if jti is not None and auth_meta.get("jti") != jti:
                continue
            self.disconnect(connection, user_id)
            try:
                await connection.close(code=code, reason=reason)
            except Exception:
                pass

    def dispatch_revocation(self, user_id: int, jti: Optional[str] = None) -> None:
        """Disconnect matching sockets locally and broadcast revocation over Redis Pub/Sub."""
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self.disconnect_user(user_id, jti=jti))
        except RuntimeError:
            if self._loop and self._loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    self.disconnect_user(user_id, jti=jti),
                    self._loop,
                )
        self.publish_cross_worker(
            {
                "kind": "revoke_ws",
                "user_id": user_id,
                "jti": jti,
            }
        )

    async def send_personal_message(self, message: dict[str, Any], user_id: int) -> None:
        """Send a JSON message to all local connections of a specific user."""
        connections = list(self.active_connections.get(user_id, set()))
        if not connections:
            return
        dead: Set[WebSocket] = set()
        for connection in connections:
            try:
                await connection.send_json(message)
            except Exception:
                dead.add(connection)
        for connection in dead:
            if user_id in self.active_connections:
                self.active_connections[user_id].discard(connection)

    def subscribe_to_conversation(self, conversation_id: int, user_id: int) -> None:
        """Mark a user as subscribed to a conversation's message stream."""
        if conversation_id not in self.conversation_subscribers:
            self.conversation_subscribers[conversation_id] = set()
        self.conversation_subscribers[conversation_id].add(user_id)

    async def broadcast_to_users(
        self,
        user_ids: list[int],
        message: dict[str, Any],
        exclude_user_id: int | None = None,
    ) -> None:
        """Deliver an event to a specific list of participant user IDs."""
        target_ids = [uid for uid in set(user_ids) if uid != exclude_user_id]
        for uid in target_ids:
            await self.send_personal_message(message, uid)

    def dispatch_from_sync(self, event: dict[str, Any]) -> None:
        """Schedule an event delivery from synchronous code safely without creating new loops."""
        target_user_id = event.get("target_user_id")
        if target_user_id is None:
            return
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self.send_personal_message(event["payload"], int(target_user_id)))
        except RuntimeError:
            if self._loop and self._loop.is_running():
                asyncio.run_coroutine_threadsafe(
                    self.send_personal_message(event["payload"], int(target_user_id)),
                    self._loop,
                )
        self.publish_cross_worker(event)


manager = ConnectionManager()


async def redis_pubsub_listener() -> None:
    """Background task subscribing to Redis Pub/Sub events for cross-worker fan-out."""
    try:
        import redis.asyncio as aioredis
    except Exception:
        return

    while True:
        client = None
        pubsub = None
        try:
            client = aioredis.Redis(
                host=settings.redis_host,
                port=settings.redis_port,
                password=settings.redis_password or None,
                decode_responses=True,
            )
            await client.ping()
            pubsub = client.pubsub()
            await pubsub.subscribe(PUBSUB_CHANNEL)
            async for raw in pubsub.listen():
                if raw.get("type") != "message":
                    continue
                try:
                    event = json.loads(raw["data"])
                    if event.get("origin_instance_id") == manager.instance_id:
                        continue
                    if event.get("kind") == "personal" and event.get("target_user_id") is not None:
                        await manager.send_personal_message(
                            event["payload"], int(event["target_user_id"])
                        )
                    elif event.get("kind") == "users" and isinstance(event.get("user_ids"), list):
                        await manager.broadcast_to_users(
                            [int(uid) for uid in event["user_ids"]],
                            event["payload"],
                            exclude_user_id=event.get("exclude_user_id"),
                        )
                    elif event.get("kind") == "revoke_ws" and event.get("user_id") is not None:
                        await manager.disconnect_user(
                            int(event["user_id"]),
                            jti=event.get("jti"),
                        )
                except Exception as exc:
                    logger.warning("Malformed Redis pubsub event: %s", exc)
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(3)
        finally:
            if pubsub is not None:
                try:
                    await pubsub.aclose()
                except Exception:
                    pass
            if client is not None:
                try:
                    await client.aclose()
                except Exception:
                    pass


async def get_ws_current_user(
    websocket: WebSocket,
    ticket: str | None = None,
) -> tuple[int, Optional[str], Optional[float]]:
    """Consume a single-use WebSocket ticket and verify active non-revoked user."""
    if not ticket:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    ticket_data = consume_ws_ticket(ticket)
    if not ticket_data or ticket_data.get("user_id") is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    try:
        user_id = int(ticket_data["user_id"])
    except (ValueError, TypeError):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    jti = ticket_data.get("jti")
    iat = ticket_data.get("iat")
    if is_token_revoked(jti, user_id, iat):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)
        return user_id, jti, iat
    finally:
        db.close()


def is_ws_session_active(user_id: int, jti: Optional[str], iat: Optional[float]) -> bool:
    """Re-verify that a connected WebSocket session's user and token are still active."""
    if is_token_revoked(jti, user_id, iat):
        return False
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        return user is not None and bool(user.is_active)
    finally:
        db.close()
