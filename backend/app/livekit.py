"""LiveKit participant token generation and room management.

Uses LiveKit's official `livekit-api` SDK so tokens carry standard LiveKit
claims (`iss` = LIVEKIT_API_KEY, signed with LIVEKIT_API_SECRET, `nbf`, `exp`,
`sub`, `name`, and `video` grants).
"""

import asyncio
import datetime as dt
import logging
from typing import Optional

import jwt
from jwt.exceptions import PyJWTError
from livekit import api as lk_api

from app.config import settings

logger = logging.getLogger(__name__)


def generate_livekit_token(
    room_name: str,
    participant_identity: str,
    participant_name: Optional[str] = None,
    ttl_seconds: int = 3600,
    can_publish: bool = True,
    can_subscribe: bool = True,
    can_publish_data: bool = True,
    is_host: bool = False,
) -> str:
    """Generate a short-lived, room-scoped LiveKit participant token."""
    grants = lk_api.VideoGrants(
        room_join=True,
        room=room_name,
        can_publish=can_publish,
        can_subscribe=can_subscribe,
        can_publish_data=can_publish_data,
        room_admin=is_host,
    )
    token = (
        lk_api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(participant_identity)
        .with_name(participant_name or participant_identity)
        .with_ttl(dt.timedelta(seconds=ttl_seconds))
        .with_grants(grants)
    )
    return token.to_jwt()


def verify_livekit_token(token: str) -> Optional[dict]:
    """Verify and decode a LiveKit participant token against LiveKit credentials."""
    try:
        payload = jwt.decode(
            token,
            settings.livekit_api_secret,
            algorithms=["HS256"],
            issuer=settings.livekit_api_key,
        )
        return payload
    except PyJWTError:
        return None


def build_room_name(meeting_id: int) -> str:
    """Build a deterministic LiveKit room name from a meeting ID."""
    return f"harvik_meeting_{meeting_id}"


def _livekit_http_url() -> str:
    """Convert ws:// or wss:// LiveKit URL to http:// or https:// for RoomService."""
    url = settings.livekit_url
    if url.startswith("wss://"):
        return "https://" + url[len("wss://") :]
    if url.startswith("ws://"):
        return "http://" + url[len("ws://") :]
    return url


async def check_livekit_health() -> str:
    """Check whether LiveKit Server RoomService RPC responds cleanly."""
    lk_client = lk_api.LiveKitAPI(
        url=_livekit_http_url(),
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        await asyncio.wait_for(
            lk_client.room.list_rooms(lk_api.ListRoomsRequest()),
            timeout=2.0,
        )
        return "healthy"
    except Exception:
        return "unavailable"
    finally:
        await lk_client.aclose()


async def delete_livekit_room(room_name: str) -> bool:
    """Best-effort close of a LiveKit room when a meeting is ended or cancelled."""
    lk_client = lk_api.LiveKitAPI(
        url=_livekit_http_url(),
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        await asyncio.wait_for(
            lk_client.room.delete_room(lk_api.DeleteRoomRequest(room=room_name)),
            timeout=3.0,
        )
        return True
    except lk_api.TwirpError as exc:
        if exc.code == "not_found":
            return True
        logger.warning("LiveKit delete_room error for %s: %s", room_name, exc.message)
        return False
    except Exception as exc:
        logger.warning("LiveKit delete_room unavailable for %s: %s", room_name, type(exc).__name__)
        return False
    finally:
        await lk_client.aclose()


async def remove_livekit_participant(room_name: str, identity: str) -> bool:
    """Best-effort disconnect of a participant from a LiveKit room."""
    lk_client = lk_api.LiveKitAPI(
        url=_livekit_http_url(),
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        await asyncio.wait_for(
            lk_client.room.remove_participant(
                lk_api.RoomParticipantIdentity(room=room_name, identity=identity)
            ),
            timeout=3.0,
        )
        return True
    except lk_api.TwirpError as exc:
        if exc.code == "not_found":
            return True
        logger.warning(
            "LiveKit remove_participant error for %s/%s: %s",
            room_name,
            identity,
            exc.message,
        )
        return False
    except Exception as exc:
        logger.warning(
            "LiveKit remove_participant unavailable for %s/%s: %s",
            room_name,
            identity,
            type(exc).__name__,
        )
        return False
    finally:
        await lk_client.aclose()


async def mute_livekit_participant_audio(room_name: str, identity: str, muted: bool = True) -> None:
    """Mute or unmute a participant's published audio tracks in LiveKit."""
    from fastapi import HTTPException, status

    lk_client = lk_api.LiveKitAPI(
        url=_livekit_http_url(),
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        info = await asyncio.wait_for(
            lk_client.room.get_participant(
                lk_api.RoomParticipantIdentity(room=room_name, identity=identity)
            ),
            timeout=3.0,
        )
        audio_tracks = [track for track in info.tracks if track.type == lk_api.TrackType.AUDIO]
        if not audio_tracks:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Participant has no published audio track",
            )
        for track in audio_tracks:
            await asyncio.wait_for(
                lk_client.room.mute_published_track(
                    lk_api.MuteRoomTrackRequest(
                        room=room_name,
                        identity=identity,
                        track_sid=track.sid,
                        muted=muted,
                    )
                ),
                timeout=3.0,
            )
    except HTTPException:
        raise
    except lk_api.TwirpError as exc:
        if exc.code == "not_found":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Participant is not currently connected to the LiveKit room",
            )
        logger.warning("LiveKit mute error for %s/%s: %s", room_name, identity, exc.message)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="LiveKit server error while updating participant mute state",
        )
    except Exception as exc:
        logger.warning(
            "LiveKit mute unavailable for %s/%s: %s",
            room_name,
            identity,
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="LiveKit server unavailable while updating participant mute state",
        )
    finally:
        await lk_client.aclose()
