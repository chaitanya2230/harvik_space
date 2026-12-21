"""Comprehensive HTTP API, WebSocket, storage, and security integration tests."""

import io
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import auth as auth_module
from app import main as main_module
from app import websocket as ws_module
from app.config import settings
from app.database import Base, User, get_db
from app.livekit import verify_livekit_token
from app.redis_client import reset_memory_fallback_state
from app.storage import LocalStorageAdapter


@pytest.fixture
def integration_env(monkeypatch, tmp_path):
    """Create an isolated SQLite DB (StaticPool) and temp storage for full HTTP/WS tests."""
    reset_memory_fallback_state()

    # Force memory fallback in unit integration tests so Redis isn't mutated outside dedicated Redis tests
    monkeypatch.setattr("app.redis_client.get_redis_client", lambda: None)

    test_storage_dir = tmp_path / "storage"
    test_storage_dir.mkdir(parents=True, exist_ok=True)
    test_adapter = LocalStorageAdapter(storage_path=str(test_storage_dir))
    monkeypatch.setattr("app.services.file_service.storage", test_adapter)

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(main_module, "SessionLocal", TestingSessionLocal)
    monkeypatch.setattr(ws_module, "SessionLocal", TestingSessionLocal)

    # Seed 1 admin, 2 active employees, 1 inactive employee
    db = TestingSessionLocal()
    admin = User(full_name="Admin User", email="admin@harvik.space", role="ADMIN", is_active=True)
    admin.set_password("AdminPass123!")
    emp1 = User(full_name="Alice Employee", email="alice@harvik.space", role="EMPLOYEE", is_active=True)
    emp1.set_password("AlicePass123!")
    emp2 = User(full_name="Bob Employee", email="bob@harvik.space", role="EMPLOYEE", is_active=True)
    emp2.set_password("BobPass123!")
    inactive = User(full_name="Disabled User", email="disabled@harvik.space", role="EMPLOYEE", is_active=False)
    inactive.set_password("DisabledPass123!")
    db.add_all([admin, emp1, emp2, inactive])
    db.commit()
    db.refresh(admin)
    db.refresh(emp1)
    db.refresh(emp2)
    db.refresh(inactive)
    users = {"admin": admin, "emp1": emp1, "emp2": emp2, "inactive": inactive}
    db.close()

    with TestClient(main_module.app) as client:
        yield client, users, TestingSessionLocal, test_storage_dir

    main_module.app.dependency_overrides.clear()
    reset_memory_fallback_state()


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/token", data={"username": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# 1. Authentication, Profile, Logout Revocation & Rate Limiting
# ---------------------------------------------------------------------------


def test_auth_login_profile_logout_revocation(integration_env):
    client, users, _, _ = integration_env

    # Unauthenticated request returns 401 JSON (not 500!)
    r = client.get("/api/user/profile")
    assert r.status_code == 401
    assert r.json()["detail"] == "Not authenticated"

    # Bad password & inactive user rejected
    assert client.post("/token", data={"username": "alice@harvik.space", "password": "wrong"}).status_code == 401
    assert client.post("/token", data={"username": "disabled@harvik.space", "password": "DisabledPass123!"}).status_code == 401

    # Valid login
    token = _login(client, "alice@harvik.space", "AlicePass123!")
    prof = client.get("/api/user/profile", headers=_auth_header(token))
    assert prof.status_code == 200
    assert prof.json()["email"] == "alice@harvik.space"

    # Update profile (previously crashed with infinite recursion)
    upd = client.put("/api/user/profile", json={"full_name": "Alice Updated"}, headers=_auth_header(token))
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Alice Updated"

    # Logout revokes token
    out = client.post("/logout", headers=_auth_header(token))
    assert out.status_code == 200
    assert client.get("/api/user/profile", headers=_auth_header(token)).status_code == 401


def test_malformed_jwt_sub_rejected_cleanly(integration_env):
    client, _, _, _ = integration_env
    bad_token = auth_module.create_access_token({"sub": "not-an-int"})
    r = client.get("/api/user/profile", headers=_auth_header(bad_token))
    assert r.status_code == 401


def test_change_password_revokes_previous_tokens(integration_env):
    client, _, _, _ = integration_env
    token1 = _login(client, "alice@harvik.space", "AlicePass123!")

    # Change password
    r = client.put(
        "/api/user/change-password",
        json={"current_password": "AlicePass123!", "new_password": "NewAlicePass123!"},
        headers=_auth_header(token1),
    )
    assert r.status_code == 200

    # Old token should be rejected
    assert client.get("/api/user/profile", headers=_auth_header(token1)).status_code == 401

    # New password works
    time.sleep(0.02)
    token2 = _login(client, "alice@harvik.space", "NewAlicePass123!")
    assert client.get("/api/user/profile", headers=_auth_header(token2)).status_code == 200


def test_login_rate_limiting(integration_env, monkeypatch):
    client, _, _, _ = integration_env
    monkeypatch.setattr(settings, "rate_limit_login_max", 3)

    for _ in range(3):
        r = client.post("/token", data={"username": "alice@harvik.space", "password": "wrong"})
        assert r.status_code == 401

    r4 = client.post("/token", data={"username": "alice@harvik.space", "password": "wrong"})
    assert r4.status_code == 429


# ---------------------------------------------------------------------------
# 2. User Management, Directory, RBAC, Admin Stats & Audit Logs
# ---------------------------------------------------------------------------


def test_user_rbac_delete_audit_and_stats(integration_env):
    client, users, _, _ = integration_env
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")
    emp_tok = _login(client, "alice@harvik.space", "AlicePass123!")

    # Employee blocked from admin routes
    assert client.get("/api/users", headers=_auth_header(emp_tok)).status_code == 403
    assert client.get("/api/admin/stats", headers=_auth_header(emp_tok)).status_code == 403
    assert client.get("/api/audit", headers=_auth_header(emp_tok)).status_code == 403
    assert client.delete(f"/api/users/{users['emp2'].id}", headers=_auth_header(emp_tok)).status_code == 403

    # Employee directory available to employees
    dir_resp = client.get("/api/users/directory?q=bob", headers=_auth_header(emp_tok))
    assert dir_resp.status_code == 200
    assert len(dir_resp.json()) == 1
    assert dir_resp.json()[0]["email"] == "bob@harvik.space"

    # Admin creates, deactivates, updates role, and deletes user
    created = client.post(
        "/api/users",
        json={"full_name": "Temp User", "email": "temp@harvik.space", "password": "TempPass123!", "role": "EMPLOYEE"},
        headers=_auth_header(admin_tok),
    )
    assert created.status_code == 201
    temp_id = created.json()["id"]

    # Admin cannot delete self or last admin
    assert client.delete(f"/api/users/{users['admin'].id}", headers=_auth_header(admin_tok)).status_code == 400
    assert client.patch(f"/api/users/{temp_id}/active?is_active=false", headers=_auth_header(admin_tok)).status_code == 200
    assert client.put(f"/api/users/{temp_id}/role", json={"role": "ADMIN"}, headers=_auth_header(admin_tok)).status_code == 200
    assert client.delete(f"/api/users/{temp_id}", headers=_auth_header(admin_tok)).status_code == 200

    # Admin stats & audit logs reflect actions
    stats = client.get("/api/admin/stats", headers=_auth_header(admin_tok))
    assert stats.status_code == 200
    assert stats.json()["total_users"] >= 4

    logs = client.get("/api/audit", headers=_auth_header(admin_tok))
    assert logs.status_code == 200
    actions = {entry["action"] for entry in logs.json()}
    assert {"login", "create_user", "toggle_active", "update_role", "delete_user"}.issubset(actions)


# ---------------------------------------------------------------------------
# 3. Meetings Lifecycle, Invitations & LiveKit Token Security
# ---------------------------------------------------------------------------


def test_meeting_lifecycle_invitations_and_livekit_tokens(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    # Alice creates a meeting
    create_resp = client.post(
        "/api/meetings",
        json={
            "title": "Architecture Sync",
            "description": "Weekly sync",
            "timezone_name": "Asia/Kolkata",
        },
        headers=_auth_header(alice_tok),
    )
    assert create_resp.status_code == 201
    meeting_id = create_resp.json()["id"]

    # Bob is NOT a participant yet -> token request must fail 403
    assert client.post("/api/meetings/token", json={"meeting_id": meeting_id}, headers=_auth_header(bob_tok)).status_code == 403

    # Alice invites Bob
    inv_resp = client.post(
        "/api/invitations",
        json={"meeting_id": meeting_id, "invitee_id": users["emp2"].id},
        headers=_auth_header(alice_tok),
    )
    assert inv_resp.status_code == 201
    inv_id = inv_resp.json()["id"]
    assert inv_resp.json()["meeting"]["title"] == "Architecture Sync"
    assert inv_resp.json()["inviter"]["email"] == "alice@harvik.space"

    # Admin (non-invitee) cannot respond to Bob's invitation
    assert (
        client.post(f"/api/invitations/{inv_id}/respond", json={"action": "accept"}, headers=_auth_header(admin_tok)).status_code
        == 403
    )

    # Bob accepts invitation -> becomes participant & sees meeting in /api/meetings
    acc_resp = client.post(
        f"/api/invitations/{inv_id}/respond",
        json={"action": "accept"},
        headers=_auth_header(bob_tok),
    )
    assert acc_resp.status_code == 200
    assert acc_resp.json()["status"] == "accepted"

    bob_meetings = client.get("/api/meetings", headers=_auth_header(bob_tok)).json()
    assert any(m["id"] == meeting_id for m in bob_meetings)

    # Bob gets LiveKit token -> verify standard LiveKit claims (iss = livekit_api_key)
    tok_resp = client.post("/api/meetings/token", json={"meeting_id": meeting_id}, headers=_auth_header(bob_tok))
    assert tok_resp.status_code == 200
    lk_data = tok_resp.json()
    assert lk_data["is_host"] is False
    decoded = verify_livekit_token(lk_data["token"])
    assert decoded is not None
    assert decoded["iss"] == settings.livekit_api_key
    assert decoded["sub"] == str(users["emp2"].id)
    assert decoded["video"]["room"] == f"harvik_meeting_{meeting_id}"
    assert decoded["video"]["roomJoin"] is True

    # Join & Leave lifecycle
    assert client.post(f"/api/meetings/{meeting_id}/join", headers=_auth_header(bob_tok)).status_code == 200
    assert client.get(f"/api/meetings/{meeting_id}", headers=_auth_header(bob_tok)).json()["status"] == "active"
    assert client.post(f"/api/meetings/{meeting_id}/leave", headers=_auth_header(bob_tok)).status_code == 200

    # Non-host cannot end meeting; host can end meeting
    assert client.post(f"/api/meetings/{meeting_id}/end", headers=_auth_header(bob_tok)).status_code == 403
    assert client.post(f"/api/meetings/{meeting_id}/end", headers=_auth_header(alice_tok)).status_code == 200

    # Ended meeting blocks new tokens
    assert client.post("/api/meetings/token", json={"meeting_id": meeting_id}, headers=_auth_header(alice_tok)).status_code == 400


# ---------------------------------------------------------------------------
# 4. Team Chat, WebSocket Authorization & Real-Time Delivery
# ---------------------------------------------------------------------------


def test_chat_and_websocket_authorization_and_broadcast(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    # Create direct conversation between Alice and Bob (and test deduplication)
    c1 = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    )
    assert c1.status_code == 201
    conv_id = c1.json()["id"]

    c2 = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp1"].id]},
        headers=_auth_header(bob_tok),
    )
    assert c2.status_code == 201
    assert c2.json()["id"] == conv_id

    # Raw JWT in query string must be rejected
    with pytest.raises(Exception):
        with client.websocket_connect(f"/ws/chat?token={bob_tok}"):
            pass

    # Helper to acquire single-use WS ticket
    def _ws_ticket(tok: str) -> str:
        t_resp = client.post("/api/ws/ticket", headers=_auth_header(tok))
        assert t_resp.status_code == 200, t_resp.text
        return t_resp.json()["ticket"]

    # Tickets are strictly single-use
    reusable_ticket = _ws_ticket(bob_tok)
    with client.websocket_connect(f"/ws/chat?ticket={reusable_ticket}") as first_ws:
        first_ws.send_json({"type": "ping"})
        assert first_ws.receive_json()["type"] == "pong"
    with pytest.raises(Exception):
        with client.websocket_connect(f"/ws/chat?ticket={reusable_ticket}"):
            pass

    # Admin (non-member) cannot subscribe to conv_id over WebSocket
    admin_ticket = _ws_ticket(admin_tok)
    with client.websocket_connect(f"/ws/chat?ticket={admin_ticket}") as admin_ws:
        admin_ws.send_json({"conversation_id": conv_id})
        ws_reply = admin_ws.receive_json()
        assert "error" in ws_reply

    # Bob connects to WS via ticket, Alice sends message via REST -> Bob receives real-time event
    bob_ticket = _ws_ticket(bob_tok)
    with client.websocket_connect(f"/ws/chat?ticket={bob_ticket}") as bob_ws:
        bob_ws.send_json({"conversation_id": conv_id})
        assert bob_ws.receive_json()["status"] == "subscribed"

        msg_resp = client.post(
            "/api/messages",
            json={"conversation_id": conv_id, "content": "Hello Bob!", "message_type": "text"},
            headers=_auth_header(alice_tok),
        )
        assert msg_resp.status_code == 201
        msg_id = msg_resp.json()["id"]

        received = bob_ws.receive_json()
        assert received["event"] == "message_created"
        assert received["message"]["content"] == "Hello Bob!"

    # Deactivating Bob immediately terminates active WS session and revokes token
    bob_ticket2 = _ws_ticket(bob_tok)
    with client.websocket_connect(f"/ws/chat?ticket={bob_ticket2}") as bob_ws2:
        bob_ws2.send_json({"conversation_id": conv_id})
        assert bob_ws2.receive_json()["status"] == "subscribed"
        assert client.patch(f"/api/users/{users['emp2'].id}/active?is_active=false", headers=_auth_header(admin_tok)).status_code == 200
        with pytest.raises(Exception):
            bob_ws2.receive_json()
    assert client.patch(f"/api/users/{users['emp2'].id}/active?is_active=true", headers=_auth_header(admin_tok)).status_code == 200

    # Bob must log in again because deactivation revoked prior tokens
    time.sleep(0.02)
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")

    # Logging out also terminates active WS session for that token
    bob_ticket3 = _ws_ticket(bob_tok)
    with client.websocket_connect(f"/ws/chat?ticket={bob_ticket3}") as bob_ws3:
        bob_ws3.send_json({"type": "ping"})
        assert bob_ws3.receive_json()["type"] == "pong"
        assert client.post("/logout", headers=_auth_header(bob_tok)).status_code == 200
        with pytest.raises(Exception):
            bob_ws3.receive_json()
    time.sleep(0.02)
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")

    # Edit via JSON body & delete
    edit_resp = client.put(
        f"/api/messages/{msg_id}",
        json={"content": "Hello Bob (edited)!"},
        headers=_auth_header(alice_tok),
    )
    assert edit_resp.status_code == 200
    assert edit_resp.json()["content"] == "Hello Bob (edited)!"

    # Bob cannot edit/delete Alice's message
    assert client.put(f"/api/messages/{msg_id}", json={"content": "hack"}, headers=_auth_header(bob_tok)).status_code == 403
    assert client.delete(f"/api/messages/{msg_id}", headers=_auth_header(bob_tok)).status_code == 403
    assert client.delete(f"/api/messages/{msg_id}", headers=_auth_header(alice_tok)).status_code == 204


# ---------------------------------------------------------------------------
# 5. File Upload/Download Security (Magic Bytes, Sanitization, IDOR)
# ---------------------------------------------------------------------------


def test_file_security_upload_download_delete(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    conv = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    ).json()

    # Spoofed PDF (contains PE executable header MZ) must be rejected
    spoof = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv["id"])},
        files={"file": ("malware.pdf", io.BytesIO(b"MZ\x90\x00fake-exe"), "application/pdf")},
        headers=_auth_header(alice_tok),
    )
    assert spoof.status_code == 400

    # Valid PDF with path traversal filename gets sanitized & stored
    up = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv["id"])},
        files={"file": ("../../evil\"report.pdf", io.BytesIO(b"%PDF-1.4\n%ValidPDF"), "application/pdf")},
        headers=_auth_header(alice_tok),
    )
    assert up.status_code == 201
    file_id = up.json()["id"]
    assert "/" not in up.json()["original_filename"]
    assert '"' not in up.json()["original_filename"]

    # Bob (conversation member) can download; Admin (non-member) gets 403 IDOR block
    dl_bob = client.get(f"/api/files/{file_id}/download", headers=_auth_header(bob_tok))
    assert dl_bob.status_code == 200
    assert dl_bob.content.startswith(b"%PDF-1.4")
    assert dl_bob.headers.get("x-content-type-options") == "nosniff"

    assert client.get(f"/api/files/{file_id}/download", headers=_auth_header(admin_tok)).status_code == 403

    # Bob cannot delete Alice's file; Alice can
    assert client.delete(f"/api/files/{file_id}", headers=_auth_header(bob_tok)).status_code == 403
    assert client.delete(f"/api/files/{file_id}", headers=_auth_header(alice_tok)).status_code == 204


def test_file_upload_rejects_orphan_ambiguous_and_unauthorized_targets(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    conv = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    ).json()

    meeting = client.post(
        "/api/meetings",
        json={"title": "Design Sync", "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    ).json()

    # Orphan upload (neither conversation_id nor meeting_id) -> 400
    orphan = client.post(
        "/api/files/upload",
        files={"file": ("note.txt", io.BytesIO(b"orphan note"), "text/plain")},
        headers=_auth_header(alice_tok),
    )
    assert orphan.status_code == 400

    # Ambiguous upload (both conversation_id and meeting_id) -> 400
    both = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv["id"]), "meeting_id": str(meeting["id"])},
        files={"file": ("note.txt", io.BytesIO(b"ambiguous note"), "text/plain")},
        headers=_auth_header(alice_tok),
    )
    assert both.status_code == 400

    # Non-member upload to conversation or meeting -> 403
    non_member_conv = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv["id"])},
        files={"file": ("note.txt", io.BytesIO(b"intrusion"), "text/plain")},
        headers=_auth_header(admin_tok),
    )
    assert non_member_conv.status_code == 403

    non_member_meeting = client.post(
        "/api/files/upload",
        data={"meeting_id": str(meeting["id"])},
        files={"file": ("note.txt", io.BytesIO(b"intrusion"), "text/plain")},
        headers=_auth_header(admin_tok),
    )
    assert non_member_meeting.status_code == 403

    # Authorized upload to meeting succeeds and downloads cleanly
    ok_meeting = client.post(
        "/api/files/upload",
        data={"meeting_id": str(meeting["id"])},
        files={"file": ("agenda.txt", io.BytesIO(b"meeting agenda"), "text/plain")},
        headers=_auth_header(alice_tok),
    )
    assert ok_meeting.status_code == 201
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")
    assert (
        client.get(
            f"/api/files/{ok_meeting.json()['id']}/download",
            headers=_auth_header(bob_tok),
        ).status_code
        == 200
    )


def test_s3_storage_adapter_init_and_async_operations(monkeypatch):
    import asyncio

    import boto3
    from botocore.exceptions import ClientError

    from app.storage import S3StorageAdapter

    with pytest.raises(ValueError):
        S3StorageAdapter(endpoint="", bucket="", region="us-east-1", access_key="", secret_key="")

    captured_calls: list[dict] = []
    store: dict[str, tuple[bytes, str]] = {}

    class FakeBody:
        def __init__(self, data: bytes):
            self._data = data
            self.closed = False

        def read(self) -> bytes:
            return self._data

        def close(self) -> None:
            self.closed = True

    class FakeS3Client:
        def put_object(self, Bucket: str, Key: str, Body: bytes, ContentType: str) -> None:
            store[Key] = (Body, ContentType)

        def get_object(self, Bucket: str, Key: str) -> dict:
            if Key not in store:
                raise ClientError({"Error": {"Code": "NoSuchKey", "Message": "Not Found"}}, "GetObject")
            data, ctype = store[Key]
            return {"Body": FakeBody(data), "ContentType": ctype}

        def head_object(self, Bucket: str, Key: str) -> dict:
            if Key not in store:
                raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadObject")
            return {}

        def delete_object(self, Bucket: str, Key: str) -> None:
            store.pop(Key, None)

    fake_client = FakeS3Client()

    def fake_boto_client(*args, **kwargs):
        captured_calls.append({"args": args, "kwargs": kwargs})
        return fake_client

    monkeypatch.setattr(boto3, "client", fake_boto_client)

    adapter = S3StorageAdapter(
        endpoint="http://minio:9000",
        bucket="harvik-files",
        region=" ",
        access_key="minioadmin",
        secret_key="minioadmin",
    )
    assert captured_calls[0]["kwargs"]["endpoint_url"] == "http://minio:9000"
    assert captured_calls[0]["kwargs"]["region_name"] is None
    assert captured_calls[0]["kwargs"]["config"].s3 == {"addressing_style": "path"}

    async def _exercise() -> None:
        key = await adapter.upload_file(b"hello-s3", "uuid-file.txt", "text/plain")
        assert key == "uuid-file.txt"
        assert await adapter.file_exists(key) is True
        body, ctype = await adapter.download_file(key)
        assert body == b"hello-s3"
        assert ctype == "text/plain"
        assert await adapter.delete_file(key) is True
        assert await adapter.file_exists(key) is False
        with pytest.raises(FileNotFoundError):
            await adapter.download_file(key)

    asyncio.run(_exercise())


def test_conversation_created_ws_and_timestamp_reordering(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")

    # Create first conversation (DM)
    dm = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    ).json()

    # Bob connects over WS via single-use ticket before group chat is created
    ticket_resp = client.post("/api/ws/ticket", headers=_auth_header(bob_tok))
    assert ticket_resp.status_code == 200
    bob_ticket = ticket_resp.json()["ticket"]

    with client.websocket_connect(f"/ws/chat?ticket={bob_ticket}") as bob_ws:
        time.sleep(0.02)
        grp = client.post(
            "/api/conversations",
            json={"name": "Release Room", "is_group": True, "participant_ids": [users["emp2"].id]},
            headers=_auth_header(alice_tok),
        )
        assert grp.status_code == 201
        grp_id = grp.json()["id"]

        created_evt = bob_ws.receive_json()
        assert created_evt["event"] == "conversation_created"
        assert created_evt["conversation_id"] == grp_id

        # Sending a message in DM updates Conversation.updated_at and reorders list above grp
        time.sleep(0.02)
        msg_resp = client.post(
            "/api/messages",
            json={"conversation_id": dm["id"], "content": "Ping DM", "message_type": "text"},
            headers=_auth_header(alice_tok),
        )
        assert msg_resp.status_code == 201

        msg_evt = bob_ws.receive_json()
        notif_evt = bob_ws.receive_json()
        events = {msg_evt["event"], notif_evt["event"]}
        assert events == {"message_created", "notification"}

    convs = client.get("/api/conversations", headers=_auth_header(bob_tok)).json()
    assert convs[0]["id"] == dm["id"]
    assert convs[0]["updated_at"] >= convs[1]["updated_at"]


def test_meeting_controls_verify_membership_and_livekit_errors(integration_env, monkeypatch):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    bob_tok = _login(client, "bob@harvik.space", "BobPass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    created = client.post(
        "/api/meetings",
        json={"title": "Control Plane Sync", "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    )
    assert created.status_code == 201
    mid = created.json()["id"]

    # Non-host cannot mute
    assert (
        client.post(
            f"/api/meetings/{mid}/participants/{users['emp1'].id}/mute",
            json={"muted": True},
            headers=_auth_header(bob_tok),
        ).status_code
        == 403
    )

    # Host cannot mute non-participant -> 404 before touching LiveKit
    assert (
        client.post(
            f"/api/meetings/{mid}/participants/{users['admin'].id}/mute",
            json={"muted": True},
            headers=_auth_header(alice_tok),
        ).status_code
        == 404
    )

    # LiveKit failure on valid participant propagates explicit error status, never fake 200
    from livekit import api as lk_api

    class FailingRoomClient:
        async def get_participant(self, _req):
            raise lk_api.TwirpError("not_found", "participant not in room")

    class FailingLiveKitAPI:
        def __init__(self, **_kwargs):
            self.room = FailingRoomClient()

        async def aclose(self):
            return None

    monkeypatch.setattr(lk_api, "LiveKitAPI", FailingLiveKitAPI)
    mute_resp = client.post(
        f"/api/meetings/{mid}/participants/{users['emp2'].id}/mute",
        json={"muted": True},
        headers=_auth_header(alice_tok),
    )
    assert mute_resp.status_code == 404

    # Transport error maps to 502 Bad Gateway
    class BrokenRoomClient:
        async def get_participant(self, _req):
            raise ConnectionError("livekit offline")

    class BrokenLiveKitAPI:
        def __init__(self, **_kwargs):
            self.room = BrokenRoomClient()

        async def aclose(self):
            return None

    monkeypatch.setattr(lk_api, "LiveKitAPI", BrokenLiveKitAPI)
    assert (
        client.post(
            f"/api/meetings/{mid}/participants/{users['emp2'].id}/mute",
            json={"muted": True},
            headers=_auth_header(alice_tok),
        ).status_code
        == 502
    )

    # Ended meeting blocks mute and add/remove participant controls
    assert client.post(f"/api/meetings/{mid}/end", headers=_auth_header(alice_tok)).status_code == 200
    assert (
        client.post(
            f"/api/meetings/{mid}/participants/{users['emp2'].id}/mute",
            json={"muted": True},
            headers=_auth_header(alice_tok),
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/meetings/{mid}/participants",
            json={"user_id": users["admin"].id},
            headers=_auth_header(alice_tok),
        ).status_code
        == 400
    )
    assert (
        client.delete(
            f"/api/meetings/{mid}/participants/{users['emp2'].id}",
            headers=_auth_header(admin_tok),
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/meetings/{mid}/participants/{users['emp2'].id}",
            headers=_auth_header(alice_tok),
        ).status_code
        == 400
    )


def test_input_validation_whitespace_timezone_and_partial_meeting_update(integration_env):
    client, users, _, _ = integration_env
    alice_tok = _login(client, "alice@harvik.space", "AlicePass123!")
    admin_tok = _login(client, "admin@harvik.space", "AdminPass123!")

    # Whitespace-only full_name rejected (422) on creation and profile update
    assert (
        client.post(
            "/api/users",
            json={
                "full_name": "   \t ",
                "email": "blankname@harvik.space",
                "password": "ValidPassword123!",
                "role": "EMPLOYEE",
            },
            headers=_auth_header(admin_tok),
        ).status_code
        == 422
    )
    assert (
        client.put(
            "/api/user/profile",
            json={"full_name": "   "},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )

    # User creation with is_active=False creates inactive user directly
    inactive_resp = client.post(
        "/api/users",
        json={
            "full_name": "Disabled Hire",
            "email": "disabled_hire@harvik.space",
            "password": "ValidPassword123!",
            "role": "EMPLOYEE",
            "is_active": False,
        },
        headers=_auth_header(admin_tok),
    )
    assert inactive_resp.status_code == 201
    assert inactive_resp.json()["is_active"] is False

    # Whitespace-only meeting title or invalid IANA timezone rejected (422)
    assert (
        client.post(
            "/api/meetings",
            json={"title": "   ", "timezone_name": "UTC"},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/meetings",
            json={"title": "Valid Title", "timezone_name": "Invalid/Mars_City"},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )

    # Valid meeting with IANA timezone and scheduled start/end
    created = client.post(
        "/api/meetings",
        json={
            "title": "  TZ Check  ",
            "scheduled_start": "2027-01-10T10:00:00Z",
            "scheduled_end": "2027-01-10T11:00:00Z",
            "timezone_name": "America/New_York",
        },
        headers=_auth_header(alice_tok),
    )
    assert created.status_code == 201
    assert created.json()["title"] == "TZ Check"
    mid = created.json()["id"]

    # Partial update with scheduled_end <= existing scheduled_start -> 422
    assert (
        client.put(
            f"/api/meetings/{mid}",
            json={"scheduled_end": "2027-01-10T09:00:00Z"},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"/api/meetings/{mid}",
            json={"timezone_name": "Not/ATimezone"},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )

    # Whitespace-only chat message rejected (422)
    conv = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["emp2"].id]},
        headers=_auth_header(alice_tok),
    ).json()
    assert (
        client.post(
            "/api/messages",
            json={"conversation_id": conv["id"], "content": "   \n ", "message_type": "text"},
            headers=_auth_header(alice_tok),
        ).status_code
        == 422
    )




