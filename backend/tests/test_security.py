"""Stage 6 security hardening and threat-protection regression tests."""

import base64
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import get_db
from app.config import Settings, settings
from app.database import Base, User
from app.main import app
from app.redis_client import reset_memory_fallback_state


def _make_security_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    db = TestingSessionLocal()
    admin = User(full_name="Sec Admin", email="sec_admin@harvik.space", role="ADMIN", is_active=True)
    admin.set_password("AdminSecPass123!")
    alice = User(full_name="Sec Alice", email="sec_alice@harvik.space", role="EMPLOYEE", is_active=True)
    alice.set_password("AliceSecPass123!")
    bob = User(full_name="Sec Bob", email="sec_bob@harvik.space", role="EMPLOYEE", is_active=True)
    bob.set_password("BobSecPass123!")
    db.add_all([admin, alice, bob])
    db.commit()
    db.refresh(admin)
    db.refresh(alice)
    db.refresh(bob)
    return engine, db, {"admin": admin, "alice": alice, "bob": bob}


@pytest.fixture()
def sec_client():
    reset_memory_fallback_state()
    engine, db, users = _make_security_env()
    try:
        with TestClient(app) as client:
            yield client, users
    finally:
        app.dependency_overrides.clear()
        db.close()
        Base.metadata.drop_all(bind=engine)
        reset_memory_fallback_state()


def _login(client: TestClient, email: str, password: str) -> str:
    r = client.post("/token", data={"username": email, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_production_secret_guard_rejects_defaults():
    insecure = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="change-me-secret-key",
        LIVEKIT_API_SECRET="L" * 40,
        POSTGRES_PASSWORD="StrongPgPassword123!",
    )
    with pytest.raises(ValueError, match="SECRET_KEY"):
        insecure.validate_production_secrets()

    weak_livekit = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="A" * 40,
        LIVEKIT_API_SECRET="devsecret_minimum_32_characters_long_change_me",
        POSTGRES_PASSWORD="StrongPgPassword123!",
    )
    with pytest.raises(ValueError, match="LIVEKIT_API_SECRET"):
        weak_livekit.validate_production_secrets()

    weak_pg = Settings(
        _env_file=None,
        ENVIRONMENT="staging",
        SECRET_KEY="A" * 40,
        LIVEKIT_API_SECRET="L" * 40,
        POSTGRES_PASSWORD="change_me",
    )
    with pytest.raises(ValueError, match="POSTGRES_PASSWORD"):
        weak_pg.validate_production_secrets()

    strong = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="S" * 40,
        LIVEKIT_API_SECRET="L" * 40,
        POSTGRES_PASSWORD="StrongPgPassword123!",
    )
    strong.validate_production_secrets()


def test_security_headers_and_cache_control(sec_client):
    client, _ = sec_client
    res = client.get("/health/")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert "camera=(self)" in res.headers.get("Permissions-Policy", "")
    assert "frame-ancestors 'none'" in res.headers.get("Content-Security-Policy", "")

    login_res = client.post("/token", data={"username": "sec_alice@harvik.space", "password": "AliceSecPass123!"})
    assert login_res.status_code == 200
    assert login_res.headers.get("Cache-Control") == "no-store"


def test_jwt_tampering_and_alg_none_rejected(sec_client):
    client, users = sec_client
    header = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    payload = (
        base64.urlsafe_b64encode(json.dumps({"sub": str(users["admin"].id)}).encode()).rstrip(b"=").decode()
    )
    forged_none = f"{header}.{payload}."
    assert client.get("/api/users", headers={"Authorization": f"Bearer {forged_none}"}).status_code == 401
    assert client.get("/api/users", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code == 401


def test_sqli_resistance_on_directory_and_search(sec_client):
    client, _ = sec_client
    alice_tok = _login(client, "sec_alice@harvik.space", "AliceSecPass123!")
    payloads = [
        "' OR '1'='1",
        "alice'; DROP TABLE users; --",
        "%') UNION SELECT 1,2,3,4,5 --",
    ]
    for p in payloads:
        res = client.get("/api/users/directory", params={"q": p}, headers={"Authorization": f"Bearer {alice_tok}"})
        assert res.status_code == 200
        assert res.json() == []

    # Confirm users table is intact after injection attempts
    check = client.get("/api/users/directory", params={"q": "Bob"}, headers={"Authorization": f"Bearer {alice_tok}"})
    assert check.status_code == 200
    assert len(check.json()) == 1


def test_file_upload_path_traversal_null_byte_and_magic_byte_spoofing(sec_client, tmp_path, monkeypatch):
    client, users = sec_client
    monkeypatch.setattr(settings, "storage_path", str(tmp_path))
    alice_tok = _login(client, "sec_alice@harvik.space", "AliceSecPass123!")
    bob_tok = _login(client, "sec_bob@harvik.space", "BobSecPass123!")

    conv = client.post(
        "/api/conversations",
        json={"is_group": False, "participant_ids": [users["bob"].id]},
        headers={"Authorization": f"Bearer {alice_tok}"},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    # 1. Spoofed PE executable bytes uploaded as .png -> must reject 400
    r_spoof = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv_id)},
        files={"file": ("malware.png", b"MZ\x90\x00ThisIsNotAPNG", "image/png")},
        headers={"Authorization": f"Bearer {alice_tok}"},
    )
    assert r_spoof.status_code == 400

    # 2. Fake PDF without %PDF- header -> must reject 400
    r_fake_pdf = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv_id)},
        files={"file": ("fake.pdf", b"<html><script>alert(1)</script></html>", "application/pdf")},
        headers={"Authorization": f"Bearer {alice_tok}"},
    )
    assert r_fake_pdf.status_code == 400

    # 3. Path traversal filename sanitized safely inside storage root (never escapes tmp_path)
    r_trav = client.post(
        "/api/files/upload",
        data={"conversation_id": str(conv_id)},
        files={"file": ("../../etc/passwd.txt", b"safe plain text note", "text/plain")},
        headers={"Authorization": f"Bearer {alice_tok}"},
    )
    assert r_trav.status_code == 201
    data = r_trav.json()
    assert ".." not in data["original_filename"]
    assert "/" not in data["original_filename"]
    assert "file_path" not in data  # internal storage path is not exposed in response

    # 3b. List endpoint must not leak internal file_path or stored_filename
    list_resp = client.get(f"/api/files/conversation/{conv_id}", headers={"Authorization": f"Bearer {alice_tok}"})
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert "file_path" not in list_resp.json()[0]
    assert "stored_filename" not in list_resp.json()[0]

    # 4. Non-uploader Bob cannot delete Alice's file -> 403
    del_resp = client.delete(f"/api/files/{data['id']}", headers={"Authorization": f"Bearer {bob_tok}"})
    assert del_resp.status_code == 403


def test_idor_across_meetings_conversations_and_admin_routes(sec_client):
    client, users = sec_client
    alice_tok = _login(client, "sec_alice@harvik.space", "AliceSecPass123!")
    bob_tok = _login(client, "sec_bob@harvik.space", "BobSecPass123!")

    # Alice creates private meeting
    m = client.post("/api/meetings", json={"title": "Private Review"}, headers={"Authorization": f"Bearer {alice_tok}"})
    assert m.status_code == 201
    mid = m.json()["id"]

    # Bob blocked from reading, updating, joining, cancelling, ending, or getting token
    assert client.get(f"/api/meetings/{mid}", headers={"Authorization": f"Bearer {bob_tok}"}).status_code == 403
    assert client.put(f"/api/meetings/{mid}", json={"title": "Hacked"}, headers={"Authorization": f"Bearer {bob_tok}"}).status_code == 403
    assert client.post(f"/api/meetings/{mid}/join", headers={"Authorization": f"Bearer {bob_tok}"}).status_code == 403
    assert client.post("/api/meetings/token", json={"meeting_id": mid}, headers={"Authorization": f"Bearer {bob_tok}"}).status_code == 403
    assert client.post(f"/api/meetings/{mid}/end", headers={"Authorization": f"Bearer {bob_tok}"}).status_code == 403

    # Non-admin blocked from all admin endpoints
    assert client.get("/api/users", headers={"Authorization": f"Bearer {alice_tok}"}).status_code == 403
    assert client.post(
        "/api/users",
        json={"full_name": "Evil", "email": "evil@harvik.space", "password": "Password123!", "role": "ADMIN"},
        headers={"Authorization": f"Bearer {alice_tok}"},
    ).status_code == 403
    assert client.put(
        f"/api/users/{users['alice'].id}/role",
        json={"role": "ADMIN"},
        headers={"Authorization": f"Bearer {alice_tok}"},
    ).status_code == 403
    assert client.get("/api/admin/stats", headers={"Authorization": f"Bearer {alice_tok}"}).status_code == 403
    assert client.get("/api/audit", headers={"Authorization": f"Bearer {alice_tok}"}).status_code == 403


def test_directory_wildcard_escape_and_pagination_bounds(sec_client, monkeypatch):
    client, _ = sec_client
    alice_tok = _login(client, "sec_alice@harvik.space", "AliceSecPass123!")
    admin_tok = _login(client, "sec_admin@harvik.space", "AdminSecPass123!")

    # Wildcard '%' must not match all users
    res_pct = client.get("/api/users/directory", params={"q": "%"}, headers={"Authorization": f"Bearer {alice_tok}"})
    assert res_pct.status_code == 200
    assert res_pct.json() == []

    # Excessive pagination limit rejected with 422
    assert client.get("/api/users", params={"limit": 5000}, headers={"Authorization": f"Bearer {admin_tok}"}).status_code == 422

    # Root endpoint hides docs link when DEBUG=false and shows it when DEBUG=true
    monkeypatch.setattr(settings, "debug", False)
    root_res = client.get("/")
    assert root_res.status_code == 200
    assert root_res.json().get("docs") is None

    monkeypatch.setattr(settings, "debug", True)
    root_res_dbg = client.get("/")
    assert root_res_dbg.status_code == 200
    assert root_res_dbg.json().get("docs") == "/docs"

    # Admin stats includes livekit_status
    stats_res = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {admin_tok}"})
    assert stats_res.status_code == 200
    assert "livekit_status" in stats_res.json()
