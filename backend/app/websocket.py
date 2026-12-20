"""WebSocket connection manager for real-time chat and notifications."""

import asyncio
import json
import logging
from typing import Any, Dict, Set

import jwt
from fastapi import WebSocket, WebSocketDisconnect, status
from jwt.exceptions import PyJWTError

from app.config import settings
from app.database import SessionLocal, User
from app.redis_client import PUBSUB_CHANNEL, is_token_revoked, publish_ws_event

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages WebSocket connections for real-time chat and notifications."""

    def __init__(self) -> None:
        self.active_connections: Dict[int, Set[WebSocket]] = {}
        self.conversation_subscribers: Dict[int, Set[int]] = {}
        self._loop: asyncio.AbstractEventLoop | None = None

    async def connect(self, websocket: WebSocket, user_id: int) -> None:
        """Accept a WebSocket connection and register it for a user."""
        self._loop = asyncio.get_running_loop()
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        logger.info("WebSocket connected user_id=%s", user_id)

    def disconnect(self, websocket: WebSocket, user_id: int) -> None:
        """Remove a WebSocket connection for a user."""
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
                for conv_id in list(self.conversation_subscribers.keys()):
                    self.conversation_subscribers[conv_id].discard(user_id)
                    if not self.conversation_subscribers[conv_id]:
                        del self.conversation_subscribers[conv_id]
        logger.info("WebSocket disconnected user_id=%s", user_id)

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

    def unsubscribe_from_conversation(self, conversation_id: int, user_id: int) -> None:
        """Remove a user's subscription to a conversation."""
        if conversation_id in self.conversation_subscribers:
            self.conversation_subscribers[conversation_id].discard(user_id)
            if not self.conversation_subscribers[conversation_id]:
                del self.conversation_subscribers[conversation_id]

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

    async def broadcast_to_conversation(
        self,
        conversation_id: int,
        message: dict[str, Any],
        exclude_user_id: int | None = None,
    ) -> None:
        """Broadcast a message to all locally subscribed users in a conversation."""
        subscribers = list(self.conversation_subscribers.get(conversation_id, set()))
        for user_id in subscribers:
            if exclude_user_id is not None and user_id == exclude_user_id:
                continue
            await self.send_personal_message(message, user_id)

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
        publish_ws_event(event)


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
    token: str | None = None,
) -> int:
    """Extract and verify the current user from a WebSocket query parameter token."""
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        raw_sub = payload.get("sub")
        if raw_sub is None:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)
        user_id = int(raw_sub)
    except (PyJWTError, ValueError, TypeError):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    if is_token_revoked(payload.get("jti"), user_id, payload.get("iat")):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)
        return user_id
    finally:
        db.close()
