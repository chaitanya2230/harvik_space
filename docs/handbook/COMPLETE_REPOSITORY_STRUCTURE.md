# COMPLETE_REPOSITORY_STRUCTURE.md

**Repository Root:** `harvik_space/` (active branch `kishore`)

---

## 1. Top-Level Directory Map

| Path | Purpose |
|---|---|
| `AGENTS.md` | Authoritative engineering rules, security mandates, AI safety boundaries, `₹0` budget rule, quality gates |
| `README.md` | Project overview, stack summary, quick start, report links |
| `.env.example` | Sanitized environment variable template (zero real secrets) |
| `.gitignore` | Excludes `.env`, `.env.test`, `TEST_ACCOUNT_CREDENTIALS.md`, `backend/storage/`, `backups/`, `deploy/coturn.conf`, `node_modules/`, `dist/` |
| `docker-compose.yml` | 5-service local/dev Compose stack (`frontend`, `backend`, `livekit`, `postgres`, `redis`) |
| `docker-compose.prod.yml` | Strict `₹0` production Compose override (adds `caddy` TLS + optional `coturn`, hides `postgres`/`redis` ports, sets `ENVIRONMENT=production`) |
| `docker-compose.test.yml` | Isolated test stack (`postgres_test:5434`, `redis_test:6380`, `livekit_test:7880`) |
| `deploy/` | Production proxy & TURN templates (`Caddyfile`, `coturn.conf.example`) |
| `livekit/livekit.yaml` | Self-hosted LiveKit SFU configuration (`7880/tcp`, `7881/tcp`, `7882/udp`, room timeouts) |
| `scripts/` | Local quality-gate runner (`verify_quality.py`) and PostgreSQL backup/restore CLI (`backup_db.py`) |
| `.github/workflows/ci.yml` | GitHub Actions CI (`frontend`, `backend`, `docker` Compose + secret + CVE audit gates) |
| `backend/` | FastAPI application, SQLAlchemy models, Alembic migrations, services, routers, pytest suites |
| `frontend/` | React + TypeScript + Vite + Tailwind CSS SPA, Redux slice, Vitest suite, Nginx config |
| `docs/` | Technical documentation (`docs/handbook/` contains the 15 current operational & architecture guides; `docs/*.md` preserves earlier phase docs) |
| Root `*.md` reports | Verification, security, capacity, dependency, readiness, and preserved Phase 1–5 historical reports |

---

## 2. Backend Tree (`backend/`)

```text
backend/
├── alembic.ini
├── Dockerfile
├── pyproject.toml                  # pytest, ruff, mypy settings
├── requirements.txt                # Pinned Python 3.12+ runtime & quality deps (0 known CVEs)
├── alembic/
│   ├── env.py                      # SQLAlchemy Base metadata & SQLALCHEMY_DATABASE_URL override
│   └── versions/
│       ├── 0001_initial.py
│       ├── 0002_phase3_phase4_tables.py
│       ├── 0003_phase5_tables.py
│       └── 0004_phase6_audit_and_constraints.py
├── app/
│   ├── auth.py                     # Argon2id, PyJWT HS256, /token, /logout, /api/user/*
│   ├── config.py                   # Pydantic Settings + validate_production_secrets()
│   ├── database.py                 # SQLAlchemy 2.0 DeclarativeBase models & SessionLocal pool
│   ├── livekit.py                  # Official livekit-api token signer, RoomService RPC, health check
│   ├── main.py                     # FastAPI app, CORS, security headers, /ws/chat, /health/*
│   ├── redis_client.py             # Redis pool, sliding-window rate limits, JWT revocation, Pub/Sub
│   ├── schemas.py                  # Pydantic v2 request/response schemas
│   ├── storage.py                  # LocalStorageAdapter (asyncio.to_thread) & S3StorageAdapter
│   ├── websocket.py                # ConnectionManager, WS JWT auth, Redis Pub/Sub listener
│   ├── routes/
│   │   ├── audit.py                # /api/audit, /api/admin/stats
│   │   ├── conversations.py        # /api/conversations/*
│   │   ├── files.py                # /api/files/*
│   │   ├── invitations.py          # /api/invitations/*
│   │   ├── meetings.py             # /api/meetings/*
│   │   ├── messages.py             # /api/messages/*
│   │   ├── notifications.py        # /api/notifications/*
│   │   └── users.py                # /api/users/* & /api/users/directory
│   └── services/
│       ├── audit_service.py
│       ├── conversation_service.py
│       ├── file_service.py
│       ├── invitation_service.py
│       ├── meeting_service.py
│       ├── message_service.py
│       ├── notification_service.py
│       └── user_service.py
└── tests/
    ├── test_api_integration.py     # Full FastAPI TestClient HTTP/WS integration tests
    ├── test_auth.py                # Auth & user service unit tests
    ├── test_basic.py               # Settings & DSN checks
    ├── test_chat.py                # Conversation & message service unit tests
    ├── test_live_services.py       # Live Postgres, Redis, LiveKit tests (RUN_LIVE_INFRA_TESTS=1)
    ├── test_meetings.py            # Meeting & LiveKit token unit tests
    ├── test_phase5.py              # Invitations, notifications, file validation tests
    └── test_security.py            # Secret guard, headers, alg:none, SQLi, traversal, IDOR, bounds
```

---

## 3. Frontend Tree (`frontend/`)

```text
frontend/
├── .eslintrc.cjs
├── Dockerfile                      # Multi-stage node:20-alpine build -> nginx:alpine
├── index.html
├── nginx.conf                      # SPA fallback, 30m upload cap, /api & /ws proxy, CSP/security headers
├── package.json                    # React 18, TS 5.5, Vite 5, Tailwind 3, LiveKit SDK, React Router 7
├── package-lock.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
└── src/
    ├── App.tsx                     # Routes, ProtectedRoute/AdminRoute/PublicRoute, 401 interceptor
    ├── index.css                   # Tailwind base + HSL design tokens
    ├── main.tsx                    # Redux Provider + ReactDOM root
    ├── lib/
    │   ├── api.ts                  # Typed Axios client, WS URL builder, error extractor
    │   └── utils.ts                # className helper
    ├── redux/
    │   ├── authSlice.ts            # token/user persistence & actions
    │   └── store.ts
    ├── pages/
    │   ├── AdminDashboardPage.tsx
    │   ├── ChatPage.tsx
    │   ├── DashboardPage.tsx
    │   ├── InvitationsPage.tsx
    │   ├── LoginPage.tsx
    │   ├── MeetingLobbyPage.tsx
    │   ├── MeetingRoomPage.tsx
    │   ├── MeetingsPage.tsx
    │   ├── NotificationsPage.tsx
    │   ├── ProfilePage.tsx
    │   ├── SettingsPage.tsx
    │   └── UserManagementPage.tsx
    ├── components/
    │   ├── ConversationList.tsx
    │   ├── FileUpload.tsx
    │   ├── Header.tsx
    │   ├── MessageInput.tsx
    │   ├── MessageThread.tsx
    │   ├── NotificationBadge.tsx
    │   ├── ParticipantList.tsx
    │   ├── Sidebar.tsx
    │   ├── VideoGrid.tsx
    │   └── ui/                     # alert, button, confirm-dialog, form, index, input, label, spinner
    └── __tests__/
        ├── app.test.tsx            # 11 Vitest component/page/state unit tests
        └── setup.ts
```
