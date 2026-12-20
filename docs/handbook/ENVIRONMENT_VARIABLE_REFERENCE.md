# ENVIRONMENT_VARIABLE_REFERENCE.md

All configuration values are loaded via `pydantic-settings` in [config.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/config.py) (`env_file=(".env", "../.env")`) and Vite build-time `VITE_*` vars in [frontend/Dockerfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/Dockerfile).

> **Security Rule (`AGENTS.md` §6):** Never commit `.env` or `.env.test`. Keep only placeholder values in [.env.example](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/.env.example).

| Variable | Scope | Default in `.env.example` | Production Requirement & Notes |
|---|---|---|---|
| `HARVIK_DOMAIN` | Caddy / Prod | `meet.harvik.example.com` | Public DNS hostname for automatic HTTPS/WSS (`deploy/Caddyfile`). |
| `VITE_API_URL` | Frontend (Public) | `""` (empty) | Leave empty when served behind same-origin Nginx/Caddy proxy; set `https://api.<domain>` if hosted separately on Cloudflare Pages. |
| `VITE_WS_URL` | Frontend (Public) | `""` (empty) | Leave empty for same-origin `wss://<host>/ws`; set `wss://api.<domain>` if split-origin. |
| `VITE_LIVEKIT_URL` | Frontend (Public) | `ws://localhost:7880` | Public WebSocket URL (`wss://<domain>/livekit` or `wss://lk.<domain>`) baked into frontend bundle at build time. |
| `ENVIRONMENT` | Backend | `development` | Set `production` (enforced by `docker-compose.prod.yml`). Triggers `validate_production_secrets()` at startup. |
| `DEBUG` | Backend | `false` | Must be `false` in production; disables `/docs`, `/redoc`, `/openapi.json` and hides `"docs"` in `GET /`. |
| `SECRET_KEY` | Backend Secret | placeholder | **Mandatory `>= 32` random chars** in `staging`/`production` (startup aborts otherwise). Signs `PyJWT` HS256 auth tokens. |
| `ALGORITHM` | Backend | `HS256` | JWT signing algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Backend | `15` | Short-lived access token TTL in minutes. |
| `POSTGRES_DB` | Postgres / Backend | `harvik_space` | PostgreSQL database name. |
| `POSTGRES_USER` | Postgres / Backend | `harvik_user` | PostgreSQL application role. |
| `POSTGRES_PASSWORD` | Postgres / Backend | placeholder | **Mandatory non-default strong password** in `staging`/`production`. |
| `POSTGRES_HOST` / `POSTGRES_PORT` | Backend | `postgres` / `5432` | Internal Docker service hostname or external TLS Postgres host (`POSTGRES_DSN` optional override). |
| `REDIS_HOST` / `REDIS_PORT` | Backend | `redis` / `6379` | Redis host and port. |
| `REDIS_PASSWORD` | Redis / Backend | placeholder | **Required in `docker-compose.prod.yml`**; passed to `--requirepass` and `redis.Redis(password=...)`. |
| `LIVEKIT_URL` | Backend | `ws://livekit:7880` | Internal backend-to-LiveKit RoomService endpoint. |
| `LIVEKIT_PUBLIC_URL` | Backend | `ws://localhost:7880` | Public `ws://`/`wss://` LiveKit URL returned by `POST /api/meetings/token`. |
| `LIVEKIT_API_KEY` | Backend & LiveKit | placeholder | LiveKit API key (`iss` claim in participant tokens). Must match `LIVEKIT_KEYS` in LiveKit container. |
| `LIVEKIT_API_SECRET` | Backend & LiveKit | placeholder | **Mandatory `>= 32` random chars** in `staging`/`production`. Must match `LIVEKIT_KEYS` (`"KEY: SECRET"` with space). |
| `CORS_ORIGINS` | Backend | `http://localhost:3000,...` | Comma-separated exact HTTPS origins allowed by FastAPI CORS (e.g. `https://meet.company.com`). |
| `RATE_LIMIT_*` | Backend | `10`/`200`/`30`/`20`/`30` per `60s` | Sliding-window limits (`LOGIN_MAX`, `LOGIN_IP_MAX`, `TOKEN_MAX`, `UPLOAD_MAX`, `INVITE_MAX`). |
| `STORAGE_TYPE` / `STORAGE_PATH` | Backend | `local` / `./storage` | `local` (Docker volume `/app/storage`) or `s3`. |
| `MAX_FILE_SIZE_MB` / `ALLOWED_FILE_EXTENSIONS` | Backend | `25` / `.pdf,.doc,.docx,...` | Upload size cap and allowlist enforced server-side + client-side. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Backend Secret | commented out | Required only when `STORAGE_TYPE=s3` (e.g. Backblaze B2 `10 GB` free S3-compatible endpoint). |
