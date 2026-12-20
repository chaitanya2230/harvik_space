# OVERALL_REQUIREMENTS_AUDIT.md — Stage 1 Complete Project Audit

**Project:** `harvik_space`  
**Audit Date:** 2026-12-20  
**Branch:** `kishore` (ahead/dirty working tree with 21 modified files and 20 untracked Phase 5/6 files)  
**Audit Basis:** Direct inspection of source code, migrations, configurations, CI, tests, and local command execution (reports treated only as historical claims, not proof).

---

## 1. Actual Implementation Status

**Overall Project Status:** `FAIL / PARTIAL` (Not production-ready)

| Area | Historical Claim in Repo Docs | Verified Actual Status | Key Evidence |
|---|---|---|---|
| **Backend unit tests (`pytest`)** | 71/71 passed | **PASS (unit/service-only)** | `python -m pytest tests/ -v` passed 71/71 tests against in-memory SQLite calling service functions directly. **Zero** HTTP route (`TestClient`), WebSocket, PostgreSQL, Redis, or LiveKit runtime tests exist. |
| **Backend HTTP / Runtime** | Complete (Phases 1–6) | **FAIL** | Multiple runtime-breaking bugs in routes/services: recursive `update_user_profile` call in `auth.py`, `http_exception_handler` returning raw `dict` instead of `JSONResponse`, un-awaited `async` storage calls in `file_service.py`, `loop.run_until_complete()` inside running event loop in `notification_service.py`, missing `GET /api/admin/stats` and `DELETE /api/users/{user_id}`, missing `audit_logs` migration. |
| **Frontend build & typecheck** | Typecheck & build passed (Phase 3/4 docs) | **FAIL** | `npx tsc --noEmit` and `npm run build` both exit with code `2` (86+ TS errors from duplicate legacy Phase 2 root files in `frontend/src/` plus missing `Alert` import in `frontend/src/pages/UserManagementPage.tsx`). `npx eslint src/` exits with code `1` (no ESLint config / pattern failure). |
| **Frontend functional flows** | Complete UI (Phases 1–6) | **FAIL** | Login sends JSON instead of form data and doesn't update Redux; `App.tsx` redirects to non-existent `/dashboard`; `MeetingLobbyPage` has infinite `useEffect` loop and `/meetings` has no meeting list/create UI; `MeetingRoomPage` has no LiveKit SDK; `ChatPage` sends empty `participant_ids: []` and doesn't connect to WebSocket; `InvitationsPage` crashes on missing nested objects; `AdminDashboardPage` calls non-existent `/api/admin/stats` and hangs loading; Tailwind CSS theme tokens (`bg-primary`, `bg-destructive`, etc.) are undefined. |
| **Database & Migrations** | Schema complete | **PARTIAL / FAIL** | 3 Alembic migrations exist (`0001_initial`, `0002_phase3_phase4_tables`, `0003_phase5_tables`), but **no `ForeignKey` constraints** exist in models or migrations, **no migration exists for `audit_logs`** (causing `POST /token` to crash against a migrated DB), and migrations have not been executed against PostgreSQL in this environment. |
| **Video Conferencing (50–100 participants)** | Phase 3 verified with limitations | **FAIL / NOT IMPLEMENTED** | LiveKit Server is **not** in `docker-compose.yml` or running; LiveKit client SDK (`livekit-client` / `@livekit/components-react`) is **not** in `frontend/package.json`; `backend/app/livekit.py` signs tokens with `settings.secret_key` without `iss` (API key) or `LIVEKIT_API_SECRET`. No 50–100 participant capacity has been tested or demonstrated. |
| **Redis Integration** | Configured | **PARTIAL (unused)** | Only `/health/redis` touches Redis. Rate limiting, WebSocket pub/sub, presence, and token revocation do not use Redis. Redis service is not running locally (`127.0.0.1:6379` closed). |
| **Security & Hardening** | Verified | **FAIL** | Weak default `SECRET_KEY`, missing `SECRET_KEY` and LiveKit vars in `.env`/`.env.example`/`docker-compose.yml`, `localStorage` JWT storage, stateless logout without revocation, unvalidated `int(user_id)` in JWT decode, `python-magic` missing from `requirements.txt` (MIME check silently bypassed), header injection risk in `Content-Disposition`, global in-memory rate limiter only (no strict login/token/upload rate limits), `audit_logs` missing migration and unused in `users.py`. |

---

## 2. Requirements Traceability Matrix

Requirements derived from `AGENTS.md`, `docs/PROJECT_OVERVIEW.md`, `docs/PROJECT_ROADMAP.md`, and the Master Finalization Specification.

| Req ID | Requirement | Source | Implementation | Verification | Status |
|---|---|---|---|---|---|
| REQ-01 | Employee login/logout, Argon2id hashing, JWT auth, active-user check | `AGENTS.md` §4.1, §6 | `backend/app/auth.py`, `frontend/src/pages/LoginPage.tsx` | Unit tests pass; HTTP login broken from frontend (JSON vs form, Redux not dispatched, `/dashboard` route missing) | **PARTIAL / FAIL** |
| REQ-02 | User profile view/edit & password change | `AGENTS.md` §4.1 | `backend/app/auth.py`, `ProfilePage.tsx`, `SettingsPage.tsx` | `PUT /api/user/profile` has infinite self-recursion bug; frontend/backend camelCase vs snake_case mismatch | **FAIL** |
| REQ-03 | Role-based access control (`ADMIN`/`EMPLOYEE`) & user CRUD | `AGENTS.md` §4.1, §4.7 | `backend/app/routes/users.py`, `UserManagementPage.tsx` | Service tests pass; `DELETE /api/users/{id}` missing; frontend `UserManagementPage.tsx` has TS error and field mismatches | **PARTIAL** |
| REQ-04 | Video & audio meetings via self-hosted LiveKit SFU | `AGENTS.md` §2, §3, §4.2 | `backend/app/livekit.py`, `MeetingLobbyPage.tsx`, `MeetingRoomPage.tsx` | LiveKit Server not deployed; LiveKit SDK not installed; token lacks LiveKit `iss`/API secret; UI controls are placeholders | **FAIL / MISSING** |
| REQ-05 | 50–100 participant meeting capacity verified by load testing | Master Objective §1, §4C; `AGENTS.md` §1, §7 | None | Not tested; no LiveKit/TURN/media capacity profile exists | **MISSING / BLOCKED** |
| REQ-06 | Meeting creation, scheduling (tz-aware), edit, cancel, join, leave, end, history | `AGENTS.md` §4.4 | `backend/app/routes/meetings.py`, `meeting_service.py` | CRUD service tests pass; `list_meetings` omits invited meetings; no leave/end/remove-participant endpoints; no frontend list/create page | **PARTIAL** |
| REQ-07 | Meeting invitations (create, list, accept, decline) | `AGENTS.md` §4.4; Roadmap Phase 5 | `routes/invitations.py`, `InvitationsPage.tsx` | Backend service tests pass; `InvitationsPage.tsx` crashes due to schema mismatch (`meeting`/`inviter` objects missing) | **PARTIAL** |
| REQ-08 | Direct & group team chat with PostgreSQL persistence | `AGENTS.md` §4.3 | `routes/conversations.py`, `routes/messages.py`, `ChatPage.tsx` | Backend service tests pass; `ChatPage.tsx` cannot resolve emails to user IDs (`participant_ids: []`), modal cannot be dismissed | **PARTIAL** |
| REQ-09 | Real-time chat & notifications via WebSockets (+ Redis pub/sub for scaling) | `AGENTS.md` §2, §3, §4.3 | `backend/app/main.py` (`/ws/chat`), `websocket.py` | Backend `/ws/chat` only echoes ack; `create_message` never broadcasts; `notification_service.py` fails on running loop; frontend never connects WS | **PARTIAL / FAIL** |
| REQ-10 | Secure file sharing (private storage, extension/MIME/size checks, auth) | `AGENTS.md` §3, §4.5, §6 | `storage.py`, `file_service.py`, `routes/files.py`, `FileUpload.tsx` | `file_service.py` forgets `await` on `async` storage methods (crashes on upload/download/delete); `python-magic` not installed; `Content-Disposition` unescaped | **FAIL** |
| REQ-11 | In-app notifications & unread state | `AGENTS.md` §4.6 | `routes/notifications.py`, `NotificationsPage.tsx`, `NotificationBadge.tsx` | Backend unit tests pass; real-time WS push broken; `NotificationBadge` polls REST only | **PARTIAL** |
| REQ-12 | Administration dashboard, health visibility, audit logging | `AGENTS.md` §4.7, §6 | `routes/audit.py`, `audit_service.py`, `AdminDashboardPage.tsx` | `audit_logs` table missing from Alembic migrations; `users.py` does not emit audit logs; `/api/admin/stats` missing; `AdminDashboardPage` hangs on load | **FAIL** |
| REQ-13 | PostgreSQL schema integrity (FKs, indexes, migrations) | `AGENTS.md` §3, §5 | `database.py`, `alembic/versions/*` | Zero `ForeignKey` constraints; missing `audit_logs` migration; not executed against PostgreSQL | **PARTIAL / FAIL** |
| REQ-14 | Security hardening (rate limiting, secret mgmt, headers, IDOR, XSS/CSRF) | `AGENTS.md` §6 | `main.py`, `config.py`, `auth.py` | In-memory global rate limiter only; weak `SECRET_KEY` default; `localStorage` tokens; no token revocation | **FAIL** |
| REQ-15 | Automated quality gates & CI/CD | `AGENTS.md` §8A, §9 | `.github/workflows/ci.yml` | Frontend `tsc`/`build`/`eslint` fail locally; backend runs unit tests only; no security/migration/integration checks in CI | **PARTIAL** |

---

## 3. Module Inventory

### Backend (`backend/app/`)
- **Core:** `main.py` (FastAPI app, CORS, broken `RateLimiter`, `/ws/chat`, broken `http_exception_handler`, health endpoints), `config.py` (`Settings` with weak `SECRET_KEY`, missing LiveKit settings, `.env` path assumes `backend/` CWD), `database.py` (10 SQLAlchemy models, no FKs), `schemas.py` (Pydantic V1 `class Config` deprecation warnings), `auth.py` (JWT, Argon2id, login/logout/profile routes, recursive bug in `PUT /api/user/profile`), `livekit.py` (non-standard token signer using `SECRET_KEY`), `storage.py` (`LocalStorageAdapter`, `S3StorageAdapter` — all async), `websocket.py` (`ConnectionManager`, `get_ws_current_user`).
- **Routes (`backend/app/routes/`):** `users.py` (missing `DELETE`, missing audit logs), `meetings.py` (missing leave/end/remove/invited-list), `conversations.py`, `messages.py` (`edit_message` takes query param instead of JSON body, no WS broadcast), `invitations.py`, `notifications.py`, `files.py` (calls sync wrapper around un-awaited async storage), `audit.py` (missing `/api/admin/stats` or health summary).
- **Services (`backend/app/services/`):** `user_service.py`, `meeting_service.py`, `conversation_service.py` (SQL `GROUP BY` issue in `get_direct_conversation`), `message_service.py`, `invitation_service.py`, `notification_service.py` (`loop.run_until_complete` fails inside FastAPI event loop), `file_service.py` (un-awaited storage coroutines, missing `python-magic`), `audit_service.py`.
- **Migrations (`backend/alembic/`):** `0001_initial.py`, `0002_phase3_phase4_tables.py`, `0003_phase5_tables.py`. Missing `0004` for `audit_logs` and missing FK/unique constraints.
- **Tests (`backend/tests/`):** `test_basic.py` (2), `test_auth.py` (23), `test_meetings.py` (14), `test_chat.py` (18), `test_phase5.py` (14). Total = 71 service/unit tests.

### Frontend (`frontend/src/`)
- **Entry & Routing:** `main.tsx`, `App.tsx` (missing `/dashboard` route, missing 404 fallback, sidebar/header shown on `/login`, missing user prop passed to `Header`/`Sidebar`, no token rehydration on reload).
- **State:** `redux/store.ts`, `redux/authSlice.ts` (never reads/writes `localStorage` or fetches `/api/user/profile` on init).
- **Active Pages (`src/pages/`):** `LoginPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `SettingsPage.tsx`, `UserManagementPage.tsx`, `MeetingLobbyPage.tsx`, `MeetingRoomPage.tsx`, `ChatPage.tsx`, `InvitationsPage.tsx`, `NotificationsPage.tsx`, `AdminDashboardPage.tsx`.
- **Dead Duplicate Pages (`src/`):** `LoginPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `SettingsPage.tsx`, `UserManagementPage.tsx` (causing 80+ TypeScript compile errors).
- **Components (`src/components/`):** `Header.tsx`, `Sidebar.tsx`, `VideoGrid.tsx` (placeholder), `ParticipantList.tsx` (static local state), `ConversationList.tsx`, `MessageThread.tsx` (broken `sender_is_current_user` check — backend doesn't return that field!), `MessageInput.tsx` (doesn't update thread on send), `FileUpload.tsx` (reset bug `(e.target as HTMLInputElement).value = ""` on form element; download link uses unauthenticated `<a href>`), `NotificationBadge.tsx`, `ui/*`.

---

## 4. Meeting Architecture Assessment

1. **Current State:** Video conferencing is **non-functional end-to-end**.
   - Backend generates a non-standard JWT signed with `settings.secret_key` instead of LiveKit's `LIVEKIT_API_KEY` (`iss` claim) and `LIVEKIT_API_SECRET`.
   - `docker-compose.yml` contains **no LiveKit Server** and **no TURN/coturn server**.
   - Frontend has **no LiveKit client SDK** (`livekit-client` / `@livekit/components-react`) and renders mocked UI placeholders in `VideoGrid.tsx` and `ParticipantList.tsx`.
   - Backend lacks meeting lifecycle endpoints needed for real rooms: `POST /api/meetings/{id}/join`, `POST /api/meetings/{id}/leave`, `POST /api/meetings/{id}/end`, `DELETE /api/meetings/{id}/participants/{user_id}`, and `GET /api/meetings` omits meetings where the user is an invited participant.
2. **50–100 Participant Feasibility Assessment:**
   - **Signaling & Auth (FastAPI + PostgreSQL + Redis):** Easily supports 100+ users if DB queries are indexed, connection pool is sized appropriately (`pool_size` >= 20), rate limiting doesn't block 100 users behind one NAT IP (`100 req/min` per IP would block a corporate office or load test!), and WebSocket uses Redis pub/sub for horizontal scaling.
   - **Media Transport (LiveKit SFU):** LiveKit Open Source SFU handles 50–100 participants in a single room **only if configured properly**:
     - **Simulcast + Adaptive Stream + Dynacast MUST be enabled** on the LiveKit client so subscribers only receive high-res video for visible/active speaker tiles and low-res thumbnails (or audio-only) in gallery pagination. Without pagination/Dynacast, subscribing to 50–100 full HD streams in a browser will exhaust client CPU/GPU and downlink bandwidth (>100 Mbps) and crash browser tabs.
     - **Pagination / Virtualization in VideoGrid:** Render e.g. max 9–16 video tiles per page + active speaker prioritization, never 100 simultaneous `<video>` decoders.
     - **Server Resources & Network:** A 100-participant SFU room with 10–25 active video publishers + audio subscribers requires significant UDP port range (e.g. `50000-50100/udp` or `rtc.tcp_port` + `use_external_ip`) and adequate host CPU/RAM/NIC bandwidth. On a single developer laptop, 50–100 real WebRTC media streams with live video encoding will hit local CPU/browser limits before LiveKit SFU limits.
     - **TURN Relay:** Restrictive corporate/NAT networks require TURN/TLS (`443` or `3478`) in production; in local Docker/host testing, ICE host/UDP candidates work on localhost/LAN.

---

## 5. 50–100 Participant Testing Strategy

Progressive ladder (`2 → 5 → 10 → 25 → 50 → 75 → 100` participants):
1. **Real Browser Media Verification (2–5 participants):** Automated headless Chromium instances (Playwright with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`) + real browser verification through Frontend → FastAPI → LiveKit Server: mic/cam toggle, screen share, participant join/leave events, active speaker, gallery pagination, host mute/remove, reconnect on disconnect, meeting end.
2. **Real LiveKit SFU Load Harness (10 → 25 → 50 → 75 → 100 participants):**
   - Use LiveKit's official open-source load tester (`lk perf` / `livekit-cli load-test`) or real WebRTC headless/SDK Go/Python/Node RTC clients connecting to the actual LiveKit Server with backend-issued JWTs (`POST /api/meetings/token`).
   - Mix realistic publisher/subscriber profiles (e.g. 5–10 video+audio publishers with simulcast + remaining audio/subscriber participants, or camera-on subset + screen share) alongside concurrent API/WebSocket load (join storm, chat messages, participant list fetches).
   - Measure at each tier: join success/failure count, p50/p95 join latency, API response time, LiveKit/backend/PostgreSQL/Redis CPU & RAM, network throughput, WebRTC packet loss/RTT/jitter (from LiveKit metrics/Prometheus or SDK stats), and disconnection/reconnect counts.
   - **Honest Bottleneck Reporting:** Because all services in this local Windows environment run on a single host under a `₹0` budget, if 75 or 100 simultaneous WebRTC clients saturate local CPU/NIC or lack a dedicated TURN/cloud node, record the exact measured ceiling (e.g. 50 passed, 75/100 CPU-bound on single host) and document the exact production sizing needed.

---

## 6. Security Risk Assessment

| ID | Severity | Finding | Location |
|---|---|---|---|
| SEC-01 | **Critical** | Weak default JWT secret (`change-me-secret-key`) and `.env` missing `SECRET_KEY`; same secret reused for LiveKit tokens | `backend/app/config.py`, `backend/app/livekit.py`, `.env` |
| SEC-02 | **Critical** | LiveKit token has no `iss` (API key) or dedicated `LIVEKIT_API_SECRET` | `backend/app/livekit.py` |
| SEC-03 | **High** | `python-magic` not installed -> MIME validation silently falls back to untrusted client `Content-Type` header | `backend/app/services/file_service.py`, `requirements.txt` |
| SEC-04 | **High** | JWT stored in `localStorage` without short-lived refresh rotation or server-side revocation on logout/disable/password-change | `frontend/src/pages/*.tsx`, `backend/app/auth.py` |
| SEC-05 | **High** | No endpoint-specific rate limiting on `/token` (brute-force), `/api/meetings/token`, `/api/files/upload`, `/api/invitations`; global in-memory limiter leaks memory and fails across instances | `backend/app/main.py` |
| SEC-06 | **High** | `Content-Disposition: attachment; filename="{original_filename}"` lacks sanitization against quotes/CRLF header injection; download links in `FileUpload.tsx` lack Bearer auth | `backend/app/routes/files.py`, `frontend/src/components/FileUpload.tsx` |
| SEC-07 | **Medium** | `int(user_id)` in `auth.py` and `websocket.py` raises unhandled `ValueError` (500) on non-integer `sub` claim | `backend/app/auth.py`, `backend/app/websocket.py` |
| SEC-08 | **Medium** | WebSocket JWT passed in URL query string (`?token=`) can leak to access logs; `websocket_chat` allows subscribing to arbitrary `conversation_id` without checking `is_conversation_member`! | `backend/app/main.py` line 141 |
| SEC-09 | **Medium** | `audit_logs` table missing Alembic migration; admin actions (`create_user`, `toggle_active`, `update_role`, `delete_user`) not logged to `audit_logs` | `backend/alembic/versions/`, `backend/app/routes/users.py` |
| SEC-10 | **Medium** | Zero `ForeignKey` constraints in SQLAlchemy models/migrations; orphan records and cross-entity integrity errors possible | `backend/app/database.py`, `alembic/versions/*` |
| SEC-11 | **Low/Ops** | `FRIENDS_SETUP_GUIDE.md` / `PHASE3_PHASE4_FINAL_ACTION_REPORT.md` documented `pg_hba.conf trust` workaround; `.env` has `DEBUG=true` and default placeholder passwords | Docs, `.env.example` |

---

## 7. Existing Harness Assessment (`AGENTS.md`)

`AGENTS.md` is already strong on product boundaries, tech stack, security principles, and Section 8A full-project testing. However, it has gaps exposed by the current broken repo:
1. **No AI Agent Safety / Untrusted Content rule** (prompt injection protection for uploaded files, user content, issues, logs, dependencies).
2. **No explicit Git workflow rules** (inspect `git status`, never force-push/rewrite history, never commit `.env`/credentials).
3. **No enforceable local/CI quality-gate script** verifying: zero dead duplicate files, `tsc --noEmit`, `eslint`, `vite build`, `ruff`, `mypy`, `pytest` (including HTTP integration tests), Alembic `upgrade head` from clean DB, and secret scanning (`detect-secrets`/pattern check).
4. **No documented `.env` loading convention** (repo root `.env` vs `backend/` working directory) or LiveKit/Redis/S3 key documentation.

---

## 8. Finalization Roadmap (Stages 2–11)

- **Stage 2 — Test Environment:** Configure isolated test DB (PostgreSQL test DB + SQLite fast unit DB), Redis, self-hosted LiveKit Server (local binary or Docker), local private storage directory, and gitignored local test credentials.
- **Stage 3 & 4 — Module-by-Module Testing & Defect Fixing:** Fix all backend runtime bugs (`auth.py`, `main.py` exception handler, `file_service.py` async awaits, `notification_service.py` async broadcast, `meetings.py` lifecycle/listing, `messages.py` WS broadcast, `users.py` DELETE + audit logs, `audit.py` + `/api/admin/stats`, DB ForeignKeys + `0004` migration, Pydantic V2 `ConfigDict`). Fix all frontend TS/build/UI/routing/state bugs, remove stale root duplicates, wire Redux + Axios + WebSocket + LiveKit SDK. Add comprehensive unit, HTTP API, DB, WebSocket, and frontend tests.
- **Stage 5 — Meeting Capacity Testing:** Integrate LiveKit Server + `livekit-client` / `@livekit/components-react` with Simulcast/Dynacast + gallery pagination. Execute progressive tests for 2, 5, 10, 25, 50, 75, 100 participants and record full telemetry.
- **Stage 6 — Security Hardening:** Enforce `SECRET_KEY` & `LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET` validation in non-debug mode, fix WebSocket conversation membership check (`SEC-08`), implement Redis-backed rate limiting on auth/token/upload/invite endpoints, add token revocation/blocklist on logout/deactivation/password change via Redis, fix file MIME verification (pure-Python magic bytes + `python-magic` optional), sanitize download headers, audit-log all privileged actions, run dependency & security scans.
- **Stage 7 — Harness Engineering:** Upgrade `AGENTS.md` (add AI Agent Safety, Git rules, Dev workflow, DB/Migration rules, Quality Gate commands), add ESLint/Ruff configs, add unified verification script and enhanced `.github/workflows/ci.yml`.
- **Stage 8 — Frontend Final Touches:** Define Tailwind theme CSS variables, ensure consistent responsive layout (mobile drawer sidebar + desktop sidebar), loading/empty/error states, confirmation dialogs, accessibility (`aria-label`, focus states, keyboard nav), and clean visual polish.
- **Stage 9 — Full Regression & E2E Testing:** Run full backend suite, frontend typecheck/lint/build/tests, Playwright E2E browser workflows (login -> chat -> files -> meetings -> invitations -> notifications -> admin).
- **Stage 10 — Deployment Verification:** Verify `docker-compose.yml` (including LiveKit service + Redis + PostgreSQL + Backend + Frontend) and ₹0 deployment architecture (Vercel/static + self-hosted container VM), backup/restore drill on test DB, health checks, and logging.
- **Stage 11 — Final Reporting:** Produce/update all 10 required reports + `AGENTS.md` + `README.md` strictly from observed evidence.

---

## 9. Required Infrastructure & Missing Dependencies

| Component | Current State | Needed for Completion (₹0 Budget) |
|---|---|---|
| **LiveKit Server (Open Source)** | Missing from `docker-compose.yml` and host | Add `livekit/livekit-server` service to `docker-compose.yml` (and/or local Windows binary `livekit-server.exe` for native testing) |
| **LiveKit Client SDK (Frontend)** | Missing from `frontend/package.json` | Add `livekit-client` and `@livekit/components-react` |
| **LiveKit Server SDK / Token lib (Backend)** | Missing from `requirements.txt` | Add `livekit-api` (official Apache-2.0 Python SDK) or compliant LiveKit JWT claims with `LIVEKIT_API_KEY` + `LIVEKIT_API_SECRET` |
| **Redis** | Configured in `docker-compose.yml`, not running locally | Start Redis (via Docker or local Windows/WSL Redis/Memurai) and integrate `redis` Python client for rate limiting, revocation, WS pub/sub |
| **PostgreSQL** | Listening on `localhost:5432` | Verify credentials, create isolated `harvik_space_test` DB, run `alembic upgrade head` |
| **Docker Daemon** | CLI installed (`29.8.2`), `docker compose` / config blocked in sandbox | Requires Docker Desktop running (and unsandboxed/host access if running Docker commands) |
| **Lint/Test Tooling** | No `.eslintrc*` in frontend; no `ruff` or `vitest`/`playwright` installed | Add ESLint config, `ruff`, `vitest` / `@testing-library/react` (or Playwright) as free open-source dev deps |
| **File MIME Detection** | `python-magic` missing on Windows | Add pure-Python magic-byte signature verification (PNG/JPEG/PDF/ZIP-OOXML/text) + optional `python-magic` |

---

## 10. Risks & Approval-Required Decisions

1. **LiveKit Server & SDK Addition (Architecture / Dependencies):**
   - `AGENTS.md` §2 already specifies Self-hosted LiveKit Server + LiveKit React/client SDK, but they are currently absent from `docker-compose.yml`, `package.json`, and `requirements.txt`.
   - *Action needed:* Approval to add `livekit/livekit-server` to `docker-compose.yml`, `livekit-client` + `@livekit/components-react` to `frontend/package.json`, and `livekit-api` (or standard LiveKit JWT + REST room client) to `backend/requirements.txt`.
2. **Authentication Token Transport (`localStorage` vs `HttpOnly` Cookie):**
   - Current code stores JWT in `localStorage` (XSS risk). Migrating to `HttpOnly; SameSite=Lax` cookies + CSRF token (or keeping short-lived Bearer + Redis revocation + CSP/XSS hardening) affects API clients and WebSocket auth.
3. **50–100 Participant Load Test Environment Constraints:**
   - On a single local Windows machine (₹0 budget), signaling + 50–100 LiveKit SFU participants using `lk perf` / Go RTC load tool can be tested locally against LiveKit Server, whereas launching 100 full headless Chrome browsers on one laptop will exhaust host RAM/CPU. We need agreement on combining 2–5 real Chromium media browsers + LiveKit RTC load-test clients for 10–100 participants.
4. **Docker / Local Service Access:**
   - Docker commands currently fail inside the terminal sandbox (`~/.docker/config.json: Access is denied`), and Redis/LiveKit are not running on localhost. Running Docker Compose or downloading local open-source binaries (`livekit-server`, `redis`) will require either Docker Desktop running outside the sandbox or host installation.
5. **Working Tree State (`kishore` branch):**
   - There are 21 modified files and 20 untracked Phase 5/6 files currently uncommitted in the working tree. We will preserve all relevant work and fix defects without resetting git history.

---

## 11. Stage 11 Post-Finalization Verification Reclassification

Sections 1–10 above preserve the **Stage 1 Baseline Audit** conducted prior to fixes. After executing Stages 2–10, all requirements are reclassified strictly from final observed code, tests, builds, and runtime evidence:

| Req ID | Requirement | Stage 1 Status | Final Stage 11 Status | Supporting Evidence |
|---|---|---|---|---|
| **REQ-01** | Employee login/logout, Argon2id, JWT, active-user check | PARTIAL / FAIL | **PASS** | `test_auth.py` (23), `test_api_integration.py` (4), `test_security.py`, `e2e_meeting_and_workflows.py` |
| **REQ-02** | Profile view/edit & password change (with token revocation) | FAIL | **PASS** | Fixed recursion in `auth.py`, `test_change_password_revokes_previous_tokens` |
| **REQ-03** | RBAC (`ADMIN`/`EMPLOYEE`) & user CRUD + directory | PARTIAL | **PASS** | Added `DELETE /api/users/{id}`, `/api/users/directory` (`limit=200`), `test_user_rbac_delete_audit_and_stats` |
| **REQ-04** | Video & audio meetings via self-hosted LiveKit SFU | FAIL / MISSING | **PASS** | Integrated `livekit/livekit-server:v1.14.1`, `livekit-api`, `livekit-client`, `@livekit/components-react`; 5-browser Playwright E2E passed (`Participants (5)`) |
| **REQ-05** | 50–100 participant capacity demonstrated & documented | MISSING / BLOCKED | **PARTIAL** | Control plane `100/100` bursts PASS (`2.056s`), SFU `2–25` `0%` packet loss PASS, `50/75/100` connect with `0` subscriber errors (`Error: 0`) but hit local Docker-Desktop-on-Windows CPU/loopback saturation (`7.2%–9.7%` loss); `coturn` TURN relay **BLOCKED** locally |
| **REQ-06** | Meeting creation, tz-aware scheduling, edit, cancel, join, leave, end, history | PARTIAL | **PASS** | Added `/join`, `/leave`, `/end`, `DELETE /participants/{id}`, `/mute`, `timezone_name`; tested in API & E2E suites |
| **REQ-07** | Meeting invitations (create, list, accept, decline) | PARTIAL | **PASS** | Fixed nested `meeting`/`inviter` schemas, UI actions, & E2E workflow |
| **REQ-08** | Direct & group team chat with PostgreSQL persistence | PARTIAL | **PASS** | Fixed direct deduplication, `MessageThread`, `ChatPage` mobile navigation & colleague search (`18` unit + integration + E2E) |
| **REQ-09** | Real-time chat & notifications via WebSockets (+ Redis pub/sub) | PARTIAL / FAIL | **PASS** | Wired Redis Pub/Sub + membership checks; `50/50` WS fanout (`807.2ms`) & live E2E chat delivery passed |
| **REQ-10** | Private file sharing (extension, magic-byte MIME, size, auth) | FAIL | **PASS (Local) / BLOCKED (S3)** | Awaited storage calls, added magic-byte & PE/ELF rejection, sanitized `Content-Disposition`, mobile Shared Files drawer; S3/MinIO server unprovisioned locally |
| **REQ-11** | In-app notifications & unread state | PARTIAL | **PASS** | Async WS push, mark-read, unread badge (`6` unit + component + E2E) |
| **REQ-12** | Admin dashboard, health visibility, audit logging | FAIL | **PASS** | Added `0004` migration (`audit_logs`), `/api/admin/stats`, audit logging on auth & user mutations |
| **REQ-13** | PostgreSQL schema integrity (FKs, indexes, migrations, backup/restore) | PARTIAL / FAIL | **PASS** | `0001 -> 0004` verified cleanly; FK & unique constraints verified; `pg_dump` clean restore parity `105\|19\|568` verified |
| **REQ-14** | Security hardening (secret guard, rate limits, revocation, headers, IDOR, SQLi/XSS) | FAIL | **PASS (App) / PARTIAL (Deps)** | Production secret guard, headers, IDOR/SQLi/upload tests pass; upstream `pip_audit` & `react-router-dom@6` CVEs documented for dependency upgrade |
| **REQ-15** | Automated quality gates & CI/CD | PARTIAL | **PASS** | `AGENTS.md` §§14–16, `pyproject.toml`, `.eslintrc.cjs`, `ci.yml`, `scripts/verify_quality.py` (`8/8` gates PASS) |
