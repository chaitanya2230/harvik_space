# INFRASTRUCTURE_AND_DEPLOYMENT_REPORT.md

**Report Date:** 2026-12-20  
**Budget Constraint:** Strictly `₹0` (open-source stack; zero paid SaaS or cloud services added)

---

## 1. Environment Separation Status

| Environment | Purpose & Isolation | Verification Status | Notes |
|---|---|---|---|
| **Local Isolated Test Stack (`harvik_test`)** | [docker-compose.test.yml](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/docker-compose.test.yml) + gitignored `.env.test` (`postgres_test:5434`, `redis_test:6380`, `livekit_test:7880/7881/7882`) | **VERIFIED** | Completely isolated from `harvik_space` ports and volumes; verified clean migrations, live integration tests, 5-browser E2E, and 2–100 capacity tests |
| **Containerized Stack (`docker-compose.yml`)** | [docker-compose.yml](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/docker-compose.yml) + [.env.example](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/.env.example) (Frontend Nginx + Backend FastAPI + LiveKit `v1.14.1` + PostgreSQL 15 + Redis 7) | **VALIDATED & BUILT** | `docker compose --env-file .env.example config --quiet` passed; both [backend/Dockerfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/Dockerfile) and [frontend/Dockerfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/Dockerfile) built cleanly (`DOCKER_BUILDS_OK`) |
| **Staging / Production Cloud** | Vercel (Frontend SPA) + Linux Cloud VM/Containers (FastAPI, LiveKit + `coturn` TURN/TLS, Managed/Self-Hosted PostgreSQL, Private S3-compatible Storage) | **BLOCKED (Not Provisioned Locally)** | Requires external cloud account/VM/DNS/TLS certificates and owner environment decisions (`AGENTS.md` §13) |

---

## 2. Deployment Fixes Applied & Verified

1. **Fixed Nginx Frontend Container Crash Loop (`frontend/Dockerfile` & `frontend/nginx.conf`):**
   - *Before:* `CMD ["nginx"]` immediately exited 0 (`harvik_space-frontend-1` looped `Restarting (0)`), `docker-compose.yml` mounted `./frontend/src` into nginx container, and lacked SPA fallback & API/WebSocket reverse proxy rules.
   - *After:* Replaced `npm install` with lockfile-deterministic `npm ci`, added [frontend/nginx.conf](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/nginx.conf) (`try_files $uri $uri/ /index.html;`, `client_max_body_size 30m`, `/api/`, `/token`, `/logout`, `/health/`, and `/ws/` WebSocket Upgrade proxy + security headers), and updated `CMD ["nginx", "-g", "daemon off;"]`.
2. **Fixed Backend Container Migrations & Healthcheck (`backend/Dockerfile`):**
   - Included `alembic.ini` and `alembic/` inside the backend image so `alembic upgrade head` runs cleanly at startup before `uvicorn`.
   - Replaced missing `curl` in `HEALTHCHECK` with standard-library `python -c "import urllib.request; ..."`.
3. **Added Self-Hosted LiveKit SFU & Persistent Storage (`docker-compose.yml` & `livekit/livekit.yaml`):**
   - Added `livekit/livekit-server:v1.14.1` service with [livekit.yaml](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/livekit/livekit.yaml) single-port UDP mux (`7880/tcp`, `7881/tcp`, `7882/udp`) and `LIVEKIT_KEYS` injected via environment variables.
   - Added `backend_storage` volume at `/app/storage` so uploaded files persist across restarts.
4. **Synced Environment Templates (`.env.example`):**
   - Fixed `VITE_API_URL=` / `VITE_WS_URL=` (and normalized trailing `/api` in `apiClient`) and documented `ENVIRONMENT`, `SECRET_KEY`, `LIVEKIT_*`, and `RATE_LIMIT_LOGIN_IP_MAX`.

---

## 3. Database Migration & Backup/Restore Verification

| Procedure | Command / Scope | Observed Evidence | Status |
|---|---|---|---|
| **Clean Schema Migration** | `alembic upgrade head` -> `alembic downgrade base` -> `alembic upgrade head` on `harvik_space_test` (`postgres_test:5434`) | Created all 12 expected relations (`users`, `roles`, `meetings`, `meeting_participants`, `conversations`, `conversation_participants`, `messages`, `meeting_invitations`, `notifications`, `file_attachments`, `audit_logs`, `alembic_version`) | **PASS** |
| **PostgreSQL Backup & Restore Drill** | `pg_dump -U ... -d harvik_space_test -f /tmp/backup_test.sql` -> `CREATE DATABASE harvik_restore_check` -> `psql -f /tmp/backup_test.sql` | Source vs. clean restored row counts matched identically: `105\|19\|568` (`users\|meetings\|audit_logs`) | **PASS** |

---

## 4. Production Deployment Prerequisites (`AGENTS.md` §9 Checklist)

Before switching `ENVIRONMENT=production` on live infrastructure:
1. Supply cryptographically random `>= 32`-character `SECRET_KEY` and `LIVEKIT_API_SECRET` plus strong `POSTGRES_PASSWORD` and `REDIS_PASSWORD` (verified enforced by startup guard).
2. Terminate TLS (`HTTPS` / `WSS`) via reverse proxy / load balancer in front of Frontend, FastAPI, and LiveKit (`wss://`).
3. Provision dedicated Linux VM resources (`4–8` vCPUs, `>= 100–250 Mbps`) for LiveKit SFU + `coturn` TURN/TLS (`3478/udp`, `443/tcp`) for symmetric NAT clients, and verify with remote load testing.
4. Configure private S3-compatible bucket (`STORAGE_TYPE=s3`, `S3_*`) or encrypted persistent storage with scheduled off-host PostgreSQL backups and retention rules.
