# harvik_space

**harvik_space** is the browser-based workplace communication platform for **Harvik Technologies**, built with React, TypeScript, Vite, Tailwind CSS, FastAPI, PostgreSQL, Redis, WebSockets, and self-hosted LiveKit Server (Open Source).

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Redux Toolkit, Tailwind CSS, `@livekit/components-react`, `livekit-client` |
| Backend | Python 3.12, FastAPI, Uvicorn, SQLAlchemy 2.0 (`DeclarativeBase` + `Mapped`), Alembic, Pydantic v2 |
| Media SFU | Self-hosted LiveKit Server (`v1.14.1`) over WebRTC (`rtc.udp_port: 7882`, `rtc.tcp_port: 7881`) |
| Database | PostgreSQL 15 (migrations `0001_initial` through `0004_phase6_audit`) |
| Cache / Real-time | Redis 7 (rate limiting, JWT `jti` revocation, WebSocket Pub/Sub coordination) |
| Storage | Private local storage (`STORAGE_TYPE=local`) or S3-compatible object storage (`STORAGE_TYPE=s3`) |
| Quality & CI | Ruff, Mypy, Pytest, ESLint, TypeScript, Vitest, Playwright, `scripts/verify_quality.py`, GitHub Actions |

---

## Implemented Modules

- **Authentication & User Profiles:** Argon2id password hashing, 15-minute JWT (`jti` + `iat`) with Redis revocation on logout/password change/deactivation/role changes, sliding-window rate limits, profile edit, and password change.
- **Administration & Audit:** Admin dashboard (`/admin`) with live user/meeting/message counts and PostgreSQL/Redis/LiveKit health checks, RBAC user provisioning & deletion (`/users`), and security audit logging (`/api/audit`).
- **Video Conferencing & Scheduling:** Instant and timezone-aware scheduled meetings (`/meetings`), invitations (`/invitations`), pre-join camera/mic lobby (`/meetings/:id/lobby`), and live LiveKit SFU conference room (`/meetings/:id/room`) with simulcast/dynacast, 9-tile paginated gallery & active-speaker layouts, screen sharing, in-room data chat, reactions, and host mute/remove/end controls.
- **Team Chat & WebSockets:** Direct (deduplicated) and group conversations (`/chat`), PostgreSQL persistence, `/ws/chat` real-time updates + Redis Pub/Sub cross-worker fan-out, unread counters, edit/delete, and colleague directory search.
- **File Sharing & Notifications:** Private conversation/meeting attachments with extension allowlisting, pure-Python magic-byte signature validation, executable-header blocking, sanitized download headers, and responsive mobile/tablet Shared Files drawer; in-app notifications (`/notifications`) with real-time unread badge updates.

---

## Quick Start (Docker Compose)

1. Copy environment template and configure strong production secrets (`SECRET_KEY`, `LIVEKIT_API_SECRET`, `POSTGRES_PASSWORD`):
   ```bash
   cp .env.example .env
   ```
2. Validate Compose configuration and build/start the full 5-service stack (`frontend`, `backend`, `livekit`, `postgres`, `redis`):
   ```bash
   docker compose --env-file .env.example config --quiet
   docker compose up -d --build
   ```
3. Access services:
   - **Frontend (Nginx SPA + Reverse Proxy):** `http://localhost:3000`
   - **Backend API:** `http://localhost:8000` (`GET /health/`, `GET /health/db`, `GET /health/redis`)
   - **LiveKit SFU:** `ws://localhost:7880` (`7881/tcp`, `7882/udp`)

> Note: When `ENVIRONMENT` is set to `staging` or `production`, FastAPI enforces non-default `>= 32`-character `SECRET_KEY`, `LIVEKIT_API_SECRET`, and non-placeholder `POSTGRES_PASSWORD` at startup. OpenAPI `/docs` is disabled unless `DEBUG=true`.

---

## Local Development & Quality Gates

Run the unified zero-cost quality gate suite from repository root:
```bash
python scripts/verify_quality.py
```

Individual commands:
- **Backend:**
  ```bash
  cd backend
  python -m ruff check app/ tests/
  python -m mypy app
  python -m pytest tests/ -v
  # Include live Postgres, Redis & LiveKit checks (requires isolated test services):
  RUN_LIVE_INFRA_TESTS=1 python -m pytest tests/test_live_services.py -v
  ```
- **Frontend:**
  ```bash
  cd frontend
  npm run lint
  npx tsc --noEmit
  npm test
  npm run build
  ```

---

## Verification & Documentation Reports

Complete operational & scaling handbook at [docs/handbook/](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/docs/INDEX.md) (15 guides covering architecture, zero-cost deployment, backups, security, and future spending register).

Detailed evidence-based engineering reports at repository root:
- [PROJECT_STATUS_AND_REQUIREMENTS_MATRIX.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/PROJECT_STATUS_AND_REQUIREMENTS_MATRIX.md)
- [MODULE_BY_MODULE_TEST_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/MODULE_BY_MODULE_TEST_REPORT.md)
- [DEPENDENCY_SECURITY_REMEDIATION_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/DEPENDENCY_SECURITY_REMEDIATION_REPORT.md)
- [MEETING_CAPACITY_AND_LOAD_TEST_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/MEETING_CAPACITY_AND_LOAD_TEST_REPORT.md)
- [SECURITY_AUDIT_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/SECURITY_AUDIT_REPORT.md)
- [INTEGRATION_AND_REGRESSION_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/INTEGRATION_AND_REGRESSION_REPORT.md)
- [ZERO_COST_INFRASTRUCTURE_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/ZERO_COST_INFRASTRUCTURE_REPORT.md)
- [HARNESS_ENGINEERING_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/HARNESS_ENGINEERING_REPORT.md)
- [FRONTEND_FINAL_REVIEW.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/FRONTEND_FINAL_REVIEW.md)
- [KNOWN_ISSUES_AND_LIMITATIONS.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/KNOWN_ISSUES_AND_LIMITATIONS.md)
- [FINAL_PROJECT_READINESS_REPORT.md](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/FINAL_PROJECT_READINESS_REPORT.md)
