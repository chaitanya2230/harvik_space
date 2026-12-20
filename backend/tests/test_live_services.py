"""Live infrastructure integration tests against PostgreSQL 15, Redis 7, and LiveKit Server.

Set RUN_LIVE_INFRA_TESTS=1 and load .env.test variables to execute against live test containers.
"""

import asyncio
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from livekit import api as lk_api
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app import main as main_module
from app import websocket as ws_module
from app.config import settings
from app.database import Meeting, get_db
from app.livekit import build_room_name, generate_livekit_token
from app.redis_client import check_rate_limit, get_redis_client, is_token_revoked, revoke_token_jti

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_LIVE_INFRA_TESTS") != "1",
    reason="Set RUN_LIVE_INFRA_TESTS=1 to run against live PostgreSQL, Redis, and LiveKit containers",
)


@pytest.fixture
def pg_client():
    pg_dsn = os.environ["POSTGRES_DSN"]
    engine = create_engine(pg_dsn, pool_pre_ping=True)
    SessionPG = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_db():
        db = SessionPG()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = override_db
    original_ws_session = ws_module.SessionLocal
    ws_module.SessionLocal = SessionPG

    with TestClient(main_module.app) as client:
        yield client, SessionPG, engine

    main_module.app.dependency_overrides.clear()
    ws_module.SessionLocal = original_ws_session


def test_postgres_fk_constraints_and_transactions(pg_client):
    client, SessionPG, engine = pg_client

    with engine.connect() as conn:
        assert conn.execute(text("SELECT 1")).scalar() == 1

    db = SessionPG()
    try:
        # ForeignKey must reject non-existent created_by on real PostgreSQL
        bad_meeting = Meeting(
            title="Orphan Meeting",
            room_name=f"orphan_{uuid.uuid4().hex}",
            created_by=99999999,
            status="scheduled",
        )
        db.add(bad_meeting)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()

    assert client.get("/health/db").status_code == 200


def test_redis_rate_limit_revocation_and_health(pg_client):
    client, _, _ = pg_client
    r = get_redis_client()
    assert r is not None
    assert r.ping() is True
    assert client.get("/health/redis").status_code == 200

    scope = f"test_rl_{uuid.uuid4().hex[:8]}"
    assert check_rate_limit(scope, "client1", max_requests=2, window_seconds=30) is True
    assert check_rate_limit(scope, "client1", max_requests=2, window_seconds=30) is True
    assert check_rate_limit(scope, "client1", max_requests=2, window_seconds=30) is False

    jti = uuid.uuid4().hex
    assert is_token_revoked(jti, user_id=1, iat=1000.0) is False
    revoke_token_jti(jti, exp_timestamp=9999999999.0)
    assert is_token_revoked(jti, user_id=1, iat=1000.0) is True


def test_livekit_server_room_lifecycle_and_token():
    async def _run():
        room_name = f"{build_room_name(90001)}_{uuid.uuid4().hex[:6]}"
        http_url = settings.livekit_url.replace("ws://", "http://").replace("wss://", "https://")
        lk = lk_api.LiveKitAPI(
            url=http_url,
            api_key=settings.livekit_api_key,
            api_secret=settings.livekit_api_secret,
        )
        try:
            room = await lk.room.create_room(lk_api.CreateRoomRequest(name=room_name))
            assert room.name == room_name

            listed = await lk.room.list_rooms(lk_api.ListRoomsRequest(names=[room_name]))
            assert len(listed.rooms) == 1

            token = generate_livekit_token(room_name=room_name, participant_identity="999", participant_name="Verifier")
            assert isinstance(token, str) and len(token) > 20

            await lk.room.delete_room(lk_api.DeleteRoomRequest(room=room_name))
        finally:
            await lk.aclose()

    asyncio.run(_run())
