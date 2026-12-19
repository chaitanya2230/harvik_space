"""WebSocket connection manager for real-time chat (Phase 4)."""

import json
import logging
from typing import Dict, Set
from fastapi import WebSocket, WebSocketDisconnect, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import SessionLocal, ConversationParticipant

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages WebSocket connections for real-time chat.

    Connections are keyed by user ID. Each user can have multiple
    concurrent connections (e.g. multiple browser tabs).
    """

    def __init__(self) -> None:
        # user_id -> set of WebSocket connections
        self.active_connections: Dict[int, Set[WebSocket]] = {}
        # conversation_id -> set of user_ids currently subscribed
        self.conversation_subscribers: Dict[int, Set[int]] = {}

    async def connect(self, websocket: WebSocket, user_id: int) -> None:
        """Accept a WebSocket connection and register it for a user."""
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        logger.info("WebSocket connected", extra={"user_id": user_id})

    def disconnect(self, websocket: WebSocket, user_id: int) -> None:
        """Remove a WebSocket connection for a user."""
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        # Clean up conversation subscriptions
        for conv_id in list(self.conversation_subscribers.keys()):
            self.conversation_subscribers[conv_id].discard(user_id)
            if not self.conversation_subscribers[conv_id]:
                del self.conversation_subscribers[conv_id]
        logger.info("WebSocket disconnected", extra={"user_id": user_id})

    async def send_personal_message(self, message: dict, user_id: int) -> None:
        """Send a message to all connections of a specific user."""
        if user_id in self.active_connections:
            dead: Set[WebSocket] = set()
            for connection in self.active_connections[user_id]:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead.add(connection)
            for connection in dead:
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

    async def broadcast_to_conversation(
        self,
        conversation_id: int,
        message: dict,
        exclude_user_id: int | None = None,
    ) -> None:
        """Broadcast a message to all users subscribed to a conversation."""
        subscribers = self.conversation_subscribers.get(conversation_id, set())
        for user_id in subscribers:
            if exclude_user_id is not None and user_id == exclude_user_id:
                continue
            await self.send_personal_message(message, user_id)


# Singleton manager instance
manager = ConnectionManager()


async def get_ws_current_user(
    websocket: WebSocket,
    token: str | None = None,
) -> int:
    """Extract and verify the current user from a WebSocket query parameter token.

    Returns the user ID, or raises WebSocketDisconnect if authentication fails.
    """
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    from jose import JWTError, jwt
    from app.config import settings
    from app.database import User

    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        user_id: str = payload.get("sub")
        if user_id is None:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)
    except JWTError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            raise WebSocketDisconnect(code=status.WS_1008_POLICY_VIOLATION)
        return int(user_id)
    finally:
        db.close()