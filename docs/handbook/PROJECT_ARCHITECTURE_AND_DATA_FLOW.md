# PROJECT_ARCHITECTURE_AND_DATA_FLOW.md

**Project:** `harvik_space` (Harvik Technologies Workplace Communication Platform)  
**Target Scale (Initial):** 50–100 registered employees; typical meetings 5–20 participants (50–100 capacity evaluated progressively)  
**Budget:** Strictly `₹0` recurring spend  

---

## 1. System Architecture Diagram

Components are marked **[Implemented]**, **[Configured / Local Verified]**, or **[Proposed for External Production]**:

```mermaid
flowchart LR
    Client["Employee Browser (React 18 + Vite + LiveKit Client SDK) [Implemented]"]

    subgraph Edge["TLS & Edge Proxy [Configured]"]
        Caddy["Caddy 2 (HTTPS / WSS Let's Encrypt) [Configured in docker-compose.prod.yml]"]
        Nginx["Nginx SPA + API/WS Reverse Proxy (frontend/nginx.conf) [Implemented]"]
    end

    subgraph AppPlane["Application & Media Plane (Private Docker Network: harvik_space_net)"]
        FastAPI["FastAPI Backend (backend/app/main.py) [Implemented]"]
        LiveKit["Self-Hosted LiveKit SFU v1.14.1 (7880/7881/tcp, 7882/udp) [Implemented]"]
        Coturn["coturn TURN/TLS Relay (3478/udp, 5349/tcp) [Configured --profile turn]"]
    end

    subgraph DataPlane["Data & Private Storage Plane (No Public Ports in Prod)"]
        PG[("PostgreSQL 15 (12 tables, 16 FKs) [Implemented]")]
        Redis[("Redis 7 (Rate limits, JWT jti, WS Pub/Sub) [Implemented]")]
        Storage["Private File Storage: Local /app/storage [Implemented] or S3/Backblaze B2 [Adapter Implemented]"]
    end

    Client -- "HTTPS / WSS" --> Caddy
    Caddy -- "HTTP" --> Nginx
    Caddy -- "/api, /token, /logout, /ws/*" --> FastAPI
    Nginx -- "/api, /token, /logout, /ws/*" --> FastAPI
    Client -- "WSS + WebRTC UDP/7882" --> LiveKit
    Client -- "TURN/TLS (NAT fallback) [Proposed]" --> Coturn
    FastAPI -- "SQLAlchemy 2.0" --> PG
    FastAPI -- "redis-py + Pub/Sub" --> Redis
    FastAPI -- "RoomService RPC + JWT" --> LiveKit
    FastAPI -- "Async thread-offloaded I/O" --> Storage
```

---

## 2. Architecture Boundaries (`AGENTS.md` §3)

1. **Frontend (`frontend/src/`):** Owns UI state, React Router v7 navigation, client-side validation, Bearer header injection (`apiClient`), WebSocket reconnection (`buildWsUrl`), and LiveKit WebRTC client (`livekit-client` with `adaptiveStream: true`, `dynacast: true`, `simulcast: true`, 9-tile `VideoGrid` pagination). Holds **no** server secrets.
2. **FastAPI Backend (`backend/app/`):** Authority for authentication (Argon2id + `PyJWT` HS256), RBAC (`ADMIN`/`EMPLOYEE`), IDOR checks, sliding-window rate limits, LiveKit room-scoped token issuance (`livekit.py`), WebSocket fan-out (`websocket.py`), file validation (`file_service.py`), and audit logging (`audit_service.py`).
3. **PostgreSQL 15 (`backend/app/database.py`, `alembic/`):** Durable source of truth for users, roles, meetings, participants, conversations, messages, invitations, notifications, file metadata, and audit logs.
4. **Redis 7 (`backend/app/redis_client.py`):** Ephemeral state only — rate-limit ZSETs (`harvik:ratelimit:*`), JWT `jti` revocations (`harvik:jwt:revoked:*`), user-level revocation timestamps (`harvik:jwt:user_revoked_before:*`), and cross-worker Pub/Sub (`harvik:ws:events`). Degrades to bounded in-memory fallback if Redis pauses while `/health/redis` fails closed (`503`).
5. **LiveKit Server `v1.14.1` (`livekit/livekit.yaml`):** Dedicated WebRTC SFU using single-port UDP mux (`7882/udp`) and TCP fallback (`7881/tcp`). Media never flows through FastAPI HTTP handlers.
6. **File Storage (`backend/app/storage.py`):** Bytes live privately in `LocalStorageAdapter` (`backend_storage` Docker volume) or `S3StorageAdapter` (S3-compatible endpoint such as Backblaze B2). Metadata lives in `file_attachments`.

---

## 3. Core End-to-End Data Flows

### 3.1 Authentication & Token Revocation
1. `LoginPage.tsx` posts `application/x-www-form-urlencoded` credentials to `POST /token` (`auth.py`).
2. Backend checks sliding-window rate limits (`harvik:ratelimit:login:*` and `login_ip:*`), verifies Argon2id password hash, requires `is_active=True`, creates a 15-minute `PyJWT` token containing `sub`, `exp`, `iat`, `jti`, and writes an `audit_logs` entry (`login` or `login_failed`).
3. `POST /logout` records `harvik:jwt:revoked:<jti>` in Redis until token expiry; `PUT /api/user/change-password`, `PATCH /api/users/{id}/active`, `PUT /api/users/{id}/role`, and `DELETE /api/users/{id}` set `harvik:jwt:user_revoked_before:<user_id>` so prior tokens fail `401`.

### 3.2 Video Meeting Lifecycle & LiveKit Token Issuance
1. Creator schedules/creates a meeting (`POST /api/meetings`) -> generates deterministic room `harvik_meeting_<id>` and adds creator (`is_host=True`).
2. Creator/participants send invitations (`POST /api/invitations`); invitee accepts (`POST /api/invitations/{id}/respond`) -> creates `MeetingParticipant` row and `Notification`.
3. `MeetingLobbyPage.tsx` previews camera/mic devices and calls `POST /api/meetings/token` (`meetings.py`). Backend verifies meeting is not `ended`/`cancelled` and `can_join_meeting(db, meeting_id, user_id)` before signing a room-scoped `livekit.api.AccessToken` (`ttl=3600s`, `roomAdmin=is_host`).
4. `MeetingRoomPage.tsx` connects directly to LiveKit SFU (`ws://` / `wss://`), calls `POST /api/meetings/{id}/join`, and renders 9-tile paginated video + DataChannel chat/reactions. Host `POST /api/meetings/{id}/end` marks the meeting `ended` in PostgreSQL and calls `delete_livekit_room` (3s `asyncio.wait_for` timeout).

### 3.3 Real-Time Chat & Notifications
1. Client opens `/ws/chat?token=<jwt>` (`main.py` -> `get_ws_current_user`) and sends `{"conversation_id": <id>}`. Backend verifies `conversation_service.is_conversation_member`.
2. `POST /api/messages` persists message in PostgreSQL, increments `unread_count` for other members, broadcasts to local sockets via `manager.broadcast_to_users`, publishes to Redis `harvik:ws:events`, and creates `Notification` rows (`manager.dispatch_from_sync`).
