"""Redis client, rate limiting, token revocation, and pub/sub helpers.

Key naming & TTL conventions (ephemeral state only — AGENTS.md Section 3):
- `harvik:ratelimit:<scope>:<client_key>`: Sliding-window sorted set (ZSET) of request
  timestamps. TTL = window_seconds.
- `harvik:jwt:revoked:<jti>`: String marker `"1"` for explicitly revoked JWTs (e.g., logout).
  TTL = remaining token lifetime in seconds.
- `harvik:jwt:user_revoked_before:<user_id>`: Unix timestamp string; tokens issued (`iat`)
  at or before this timestamp are rejected (used on password change, deactivation, role change).
  TTL = access_token_expire_minutes * 60.
- `harvik:ws:events`: Pub/Sub channel for broadcasting chat and notification events across
  multiple backend instances.

Failure behavior:
- Health check (`/health/redis`) fails closed (returns 503).
- Rate limiting and token revocation fall back to an in-memory bounded store when Redis is
  unreachable (e.g., in isolated unit tests), logging a warning once rather than crashing
  unrelated requests, while `/health/redis` surfaces the outage.
"""

import json
import logging
import threading
import time
import uuid
from typing import Any, Optional

import redis

from app.config import settings

logger = logging.getLogger(__name__)

PUBSUB_CHANNEL = "harvik:ws:events"

_sync_client: Optional[redis.Redis] = None
_client_lock = threading.Lock()
_memory_revoked_jti: dict[str, float] = {}
_memory_user_revoked_before: dict[int, float] = {}
_memory_rate_windows: dict[str, list[float]] = {}
_memory_ws_tickets: dict[str, tuple[dict[str, Any], float]] = {}


def get_redis_client(verify_ping: bool = False) -> Optional[redis.Redis]:
    """Return a cached thread-safe synchronous Redis client if configured/reachable."""
    global _sync_client
    if _sync_client is None:
        with _client_lock:
            if _sync_client is None:
                try:
                    candidate = redis.Redis(
                        host=settings.redis_host,
                        port=settings.redis_port,
                        password=settings.redis_password or None,
                        decode_responses=True,
                        socket_connect_timeout=1.5,
                        socket_timeout=1.5,
                        health_check_interval=30,
                        max_connections=200,
                    )
                    candidate.ping()
                    _sync_client = candidate
                except Exception:
                    _sync_client = None
                    return None
    if verify_ping and _sync_client is not None:
        try:
            _sync_client.ping()
        except Exception:
            _sync_client = None
            return None
    return _sync_client


def reset_memory_fallback_state() -> None:
    """Clear in-memory fallback stores (used by test suites)."""
    _memory_revoked_jti.clear()
    _memory_user_revoked_before.clear()
    _memory_rate_windows.clear()
    _memory_ws_tickets.clear()


def check_rate_limit(scope: str, client_key: str, max_requests: int, window_seconds: int) -> bool:
    """Sliding-window rate limiter backed by Redis with in-memory fallback.

    Returns True if the request is allowed, False if rate limit exceeded.
    """
    now = time.time()
    cutoff = now - window_seconds
    redis_key = f"harvik:ratelimit:{scope}:{client_key}"

    client = get_redis_client()
    if client is not None:
        try:
            pipe = client.pipeline()
            pipe.zremrangebyscore(redis_key, "-inf", cutoff)
            pipe.zcard(redis_key)
            pipe.zadd(redis_key, {f"{now}:{uuid.uuid4().hex[:8]}": now})
            pipe.expire(redis_key, window_seconds)
            _, current_count, _, _ = pipe.execute()
            return int(current_count) < max_requests
        except Exception as exc:
            logger.warning("Redis rate limit fallback due to error: %s", exc)

    # Bounded in-memory fallback
    bucket = _memory_rate_windows.get(redis_key, [])
    bucket = [ts for ts in bucket if ts > cutoff]
    if len(bucket) >= max_requests:
        _memory_rate_windows[redis_key] = bucket
        return False
    bucket.append(now)
    _memory_rate_windows[redis_key] = bucket
    if len(_memory_rate_windows) > 10000:
        # Evict oldest empty/expired keys to prevent unbounded growth
        for key in list(_memory_rate_windows.keys())[:2000]:
            _memory_rate_windows.pop(key, None)
    return True


def revoke_token_jti(jti: str, exp_timestamp: float) -> None:
    """Revoke a specific JWT ID until its expiration."""
    ttl = max(1, int(exp_timestamp - time.time()))
    redis_key = f"harvik:jwt:revoked:{jti}"
    client = get_redis_client()
    if client is not None:
        try:
            client.setex(redis_key, ttl, "1")
            return
        except Exception as exc:
            logger.warning("Redis revoke_token_jti fallback: %s", exc)

    _memory_revoked_jti[jti] = exp_timestamp


def revoke_user_tokens(user_id: int) -> None:
    """Invalidate all tokens issued at or before now for a user."""
    now = time.time()
    ttl = max(60, settings.access_token_expire_minutes * 60)
    redis_key = f"harvik:jwt:user_revoked_before:{user_id}"
    client = get_redis_client()
    if client is not None:
        try:
            client.setex(redis_key, ttl, str(now))
            return
        except Exception as exc:
            logger.warning("Redis revoke_user_tokens fallback: %s", exc)

    _memory_user_revoked_before[user_id] = now


def is_token_revoked(jti: Optional[str], user_id: int, iat: Optional[float]) -> bool:
    """Check whether a token has been revoked individually or by user-level invalidation."""
    now = time.time()
    client = get_redis_client()
    if client is not None:
        try:
            if jti and client.get(f"harvik:jwt:revoked:{jti}"):
                return True
            revoked_before = client.get(f"harvik:jwt:user_revoked_before:{user_id}")
            if isinstance(revoked_before, (str, bytes, int, float)) and iat is not None and float(iat) <= float(revoked_before):
                return True
            return False
        except Exception as exc:
            logger.warning("Redis is_token_revoked fallback: %s", exc)

    if jti and jti in _memory_revoked_jti:
        if _memory_revoked_jti[jti] > now:
            return True
        _memory_revoked_jti.pop(jti, None)

    revoked_before_mem = _memory_user_revoked_before.get(user_id)
    if revoked_before_mem is not None and iat is not None and float(iat) <= revoked_before_mem:
        return True
    return False


def publish_ws_event(event: dict[str, Any]) -> bool:
    """Publish a real-time WebSocket event to Redis Pub/Sub."""
    client = get_redis_client()
    if client is None:
        return False
    try:
        client.publish(PUBSUB_CHANNEL, json.dumps(event))
        return True
    except Exception as exc:
        logger.warning("Redis publish_ws_event failed: %s", exc)
        return False


def store_ws_ticket(
    ticket: str,
    user_id: int,
    jti: Optional[str],
    iat: Optional[float],
    ttl_seconds: int = 30,
) -> None:
    """Store a single-use short-lived WebSocket authentication ticket in Redis."""
    payload = {"user_id": user_id, "jti": jti, "iat": iat}
    redis_key = f"harvik:ws:ticket:{ticket}"
    client = get_redis_client()
    if client is not None:
        try:
            client.setex(redis_key, ttl_seconds, json.dumps(payload))
            return
        except Exception as exc:
            logger.warning("Redis store_ws_ticket fallback: %s", exc)

    now = time.time()
    # Prune expired in-memory tickets to keep bounded size
    for k in [k for k, (_, exp) in _memory_ws_tickets.items() if exp <= now]:
        _memory_ws_tickets.pop(k, None)
    _memory_ws_tickets[ticket] = (payload, now + ttl_seconds)


def consume_ws_ticket(ticket: str) -> Optional[dict[str, Any]]:
    """Atomically retrieve and delete a single-use WebSocket ticket."""
    if not ticket:
        return None
    redis_key = f"harvik:ws:ticket:{ticket}"
    client = get_redis_client()
    if client is not None:
        try:
            pipe = client.pipeline()
            pipe.get(redis_key)
            pipe.delete(redis_key)
            raw, _ = pipe.execute()
            if not raw:
                return None
            data = json.loads(raw)
            return data if isinstance(data, dict) else None
        except Exception as exc:
            logger.warning("Redis consume_ws_ticket fallback: %s", exc)

    entry = _memory_ws_tickets.pop(ticket, None)
    if entry is None:
        return None
    payload, exp = entry
    if exp <= time.time():
        return None
    return payload
