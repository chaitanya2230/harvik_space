# SECURITY_AND_ACCESS_CONTROL_GUIDE.md

---

## 1. Authentication & Session Security

- **Password Hashing:** Argon2id via `argon2-cffi` (`User.set_password`, `User.verify_password` in `backend/app/database.py`). Plaintext passwords are never stored or logged.
- **JWT Issuance (`backend/app/auth.py`):** Uses `PyJWT[crypto]` (`HS256`) with `15`-minute TTL (`ACCESS_TOKEN_EXPIRE_MINUTES=15`), `sub` (integer user ID as string), `iat`, `exp`, and `jti` (UUID hex). Explicit `algorithms=[settings.algorithm]` rejects `alg: none` and algorithm confusion.
- **Immediate Revocation (`backend/app/redis_client.py`):**
  - `POST /logout`: stores `harvik:jwt:revoked:<jti>` until `exp`.
  - Password change, admin deactivation, role change, and user deletion: updates `harvik:jwt:user_revoked_before:<user_id>` so all older tokens are rejected (`401`).
- **Production Secret Guard (`backend/app/config.py`):** When `ENVIRONMENT` is `staging` or `production`, startup aborts with `ValueError` if `SECRET_KEY` or `LIVEKIT_API_SECRET` is `< 32` chars or matches any placeholder default, or if `POSTGRES_PASSWORD` uses a placeholder.

---

## 2. Role-Based Access Control (RBAC) & IDOR Protection

| Resource | Enforcement Rules (Backend-Authoritative) |
|---|---|
| **Users & Admin Stats** | `GET/POST/DELETE /api/users*`, `PATCH .../active`, `PUT .../role`, `GET /api/admin/stats`, `GET/POST /api/audit` require `get_current_admin_user` (`role == "ADMIN"`). `GET /api/users/{id}` permits only owner or `ADMIN`. Self-delete, self-deactivation, and demoting/deleting last active admin return `400`. |
| **Meetings & LiveKit** | `GET/PUT/cancel/join/leave/end/participants/token` check `created_by` or `MeetingParticipant` membership (`403` otherwise). Only host (`is_meeting_host`) can add/remove/mute participants or end meetings. LiveKit tokens are short-lived (`3600s`), room-scoped (`harvik_meeting_<id>`), and grant `roomAdmin=is_host` only to hosts. |
| **Chat & WebSockets** | Conversations, messages, and `/ws/chat` subscriptions verify `is_conversation_member` (`403` / WS error otherwise). Edit/delete message requires `sender_id == current_user.id`. |
| **Files & Notifications** | Upload/list/download verify conversation/meeting membership (`403` otherwise); delete requires `uploader_id == current_user.id`. Notifications verify `user_id == current_user.id`. |

---

## 3. Input Validation, Rate Limiting & Headers

- **Rate Limits (Redis Sliding-Window ZSET):** Login (`10`/min per `ip:email`, `200`/min per IP), `/api/meetings/token` (`30`/min), `/api/files/upload` (`20`/min), `/api/invitations` (`30`/min) -> `429 Too Many Requests`.
- **File Upload Validation (`file_service.py`):** 25 MB size cap, extension allowlist, `sanitize_filename()`, executable header rejection (`MZ`, `\x7fELF`, Mach-O, `#!`), magic-byte signature verification per extension, `FileAttachmentResponse` omits `stored_filename` and `file_path`, and downloads return `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.
- **Query Safety:** SQLAlchemy parameterized queries prevent SQLi; `search_active_directory` escapes `%`, `_`, `\`; all list routes enforce `Query` `skip >= 0` and `limit` bounds.
- **HTTP Headers:** FastAPI attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and `Cache-Control: no-store` on auth/token/user routes; Nginx & Caddy add SPA CSP and HSTS (in `Caddyfile`).
