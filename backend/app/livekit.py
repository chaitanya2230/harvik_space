"""LiveKit participant token generation.

LiveKit tokens are standard JWTs with video room grants.
Since the livekit-server-sdk package is not available in this environment,
tokens are generated manually using python-jose (already a project dependency).

Token structure:
{
  "sub": "<participant-identity>",
  "name": "<display-name>",
  "video": {
    "room": "<room-name>",
    "roomJoin": true,
    "canPublish": true,
    "canSubscribe": true,
    "canPublishData": true
  },
  "exp": <unix-timestamp>
}
"""

import time
from jose import JWTError, jwt
from typing import Optional

from app.config import settings


def generate_livekit_token(
    room_name: str,
    participant_identity: str,
    participant_name: Optional[str] = None,
    ttl_seconds: int = 3600,
    can_publish: bool = True,
    can_subscribe: bool = True,
    can_publish_data: bool = True,
) -> str:
    """Generate a short-lived, room-scoped LiveKit participant token.

    Args:
        room_name: The LiveKit room name the participant may join.
        participant_identity: Unique identity for the participant (e.g. user ID).
        participant_name: Optional display name for the participant.
        ttl_seconds: Token time-to-live in seconds (default 1 hour).
        can_publish: Whether the participant can publish tracks.
        can_subscribe: Whether the participant can subscribe to tracks.
        can_publish_data: Whether the participant can publish data messages.

    Returns:
        A signed JWT access token string.
    """
    now = int(time.time())
    payload = {
        "sub": participant_identity,
        "name": participant_name or participant_identity,
        "video": {
            "room": room_name,
            "roomJoin": True,
            "canPublish": can_publish,
            "canSubscribe": can_subscribe,
            "canPublishData": can_publish_data,
        },
        "exp": now + ttl_seconds,
    }

    token = jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)
    return token


def verify_livekit_token(token: str) -> Optional[dict]:
    """Verify and decode a LiveKit participant token.

    Args:
        token: The JWT token string to verify.

    Returns:
        The decoded token payload if valid, None otherwise.
    """
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        return payload
    except JWTError:
        return None


def build_room_name(meeting_id: int) -> str:
    """Build a deterministic LiveKit room name from a meeting ID.

    Args:
        meeting_id: The application meeting ID.

    Returns:
        A room name string scoped to the meeting.
    """
    return f"harvik_meeting_{meeting_id}"