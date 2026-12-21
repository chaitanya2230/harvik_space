# Harvik Space — Production Environment Variable Reference (Option 1)

> **Security Mandate:** Never commit `.env` or real credentials to Git or documentation. Populate `.env` directly on the Oracle Cloud VM using randomly generated secrets.

---

## 1. Frontend Build-Time Arguments (`frontend` in `docker-compose.prod.yml`)

In Option 1, Caddy + Nginx serve the SPA and reverse-proxy API/WebSockets/LiveKit on **one origin** (`https://<HARVIK_DOMAIN>`).

| Variable | Production `.env` Value | Purpose |
|---|---|---|
| `VITE_API_URL` | `""` (empty) | Uses relative `/api/*`, `/token`, `/logout` requests over HTTPS via Caddy -> `backend:8000` (zero CORS complexity). |
| `VITE_WS_URL` | `""` (empty) | Uses `window.location.host` (`wss://<HARVIK_DOMAIN>/ws/...`) via Caddy -> `backend:8000`. |
| `VITE_LIVEKIT_URL` | `wss://<HARVIK_DOMAIN>/livekit` | Public fallback WebSocket URL; runtime room joins receive `livekit_url` from backend `LIVEKIT_PUBLIC_URL`. |

---

## 2. Caddy Reverse Proxy & Domain Variable

| Variable | `.env.example` Placeholder | Required in Prod | Notes |
|---|---|---|---|
| `HARVIK_DOMAIN` | `REPLACE_WITH_TEMP_HOST_OR_COLON_80` | **Yes** | Temporary `.sslip.io` HTTPS hostname (`<vm-ip-with-hyphens>.sslip.io`), `:80` (raw IP HTTP testing), or future company domain (`app.company.com` / `meet.company.com`) served by [deploy/Caddyfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/deploy/Caddyfile). |

---

## 3. FastAPI Backend Variables (`backend` in `docker-compose.prod.yml`)

Validated on startup by `Settings.validate_production_secrets()` ([backend/app/config.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/config.py)):

| Variable | Required Production Setting | Security / Startup Validation |
|---|---|---|
| `ENVIRONMENT` | `production` | Enables strict secret rejection at startup. |
| `DEBUG` | `false` | Disables `/docs`, `/redoc`, `/openapi.json` and stack trace leakage. |
| `SECRET_KEY` | Unique ≥32-char random string | Startup fails if empty, placeholder, or `< 32` chars. |
| `ALGORITHM` | `HS256` | Signed via `PyJWT[crypto]==2.15.1`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | Short-lived access JWT expiry. |
| `POSTGRES_DB` | `harvik_space` | PostgreSQL database name inside internal `postgres` service. |
| `POSTGRES_USER` | `harvik_user` | Non-default Postgres role. |
| `POSTGRES_PASSWORD` | Strong unique random password | Rejects default placeholders (`change_me`, `postgres`, `password`, etc.). |
| `POSTGRES_HOST` | `postgres` | Internal Docker bridge hostname (port `5432` stays unmapped in `docker-compose.prod.yml`). |
| `POSTGRES_PORT` | `5432` | Internal port only. |
| `REDIS_HOST` | `redis` | Internal Docker bridge hostname (port `6379` stays unmapped in `docker-compose.prod.yml`). |
| `REDIS_PORT` | `6379` | Internal port only. |
| `REDIS_PASSWORD` | Strong unique random password | Enforced via `redis-server --requirepass` and required by `docker-compose.prod.yml`. |
| `LIVEKIT_URL` | `ws://livekit:7880` | Internal backend -> LiveKit control connection. |
| `LIVEKIT_PUBLIC_URL` | `wss://<HARVIK_DOMAIN>/livekit` | **Important:** Must override `.env.example`'s `ws://localhost:7880`; returned to meeting clients by `/api/meetings/token`. |
| `LIVEKIT_API_KEY` | Unique key identifier | Matched with `livekit` container `LIVEKIT_KEYS`. |
| `LIVEKIT_API_SECRET` | Unique ≥32-char random secret | Startup fails if placeholder or `< 32` chars. |
| `CORS_ORIGINS` | `https://<HARVIK_DOMAIN>` | **Important:** Must override `.env.example`'s `http://localhost:3000` values in `.env`. |
| `STORAGE_TYPE` | `local` | Private volume `backend_storage` mounted at `/app/storage`. |
| `STORAGE_PATH` | `/app/storage` | Server-side private directory. |
| `MAX_FILE_SIZE_MB` | `25` | Matches `client_max_body_size 30m` headroom in `frontend/nginx.conf`. |
| `ALLOWED_FILE_EXTENSIONS` | `.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv` | Enforced server-side alongside content checks. |
| `RATE_LIMIT_LOGIN_MAX` | `10` | Per-account login limit per window (`60s` default). |
| `RATE_LIMIT_LOGIN_IP_MAX` | `200` | Per-IP login limit per window (`60s` default). |
