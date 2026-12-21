# Harvik Space — Zero-Cost Production Deployment Architecture (Option 1)

**Selected Architecture:** Single-Origin **Oracle Cloud Always Free Linux VM** (`VM.Standard.A1.Flex`) + **GitHub** (`harvik_space`) serving the React/Vite SPA, FastAPI REST/WebSockets, PostgreSQL, Redis, LiveKit WebRTC SFU, and private file storage behind Caddy 2 TLS.  
**Why Single-VM Caddy/Nginx Instead of Vercel / Cloudflare Pages:** Vercel Hobby prohibits internal company/business use (Vercel Pro costs `$20/mo/seat`), and Cloudflare Pages was excluded by owner decision. Oracle Cloud Services Agreement (CSA) permits internal business operations on Always Free `VM.Standard.A1.Flex` at **₹0/month**.  
**Deployment Status:** Configured in repository; external cloud provisioning is **BLOCKED** pending Oracle Cloud account/VM creation and owner DNS approval.

---

## 1. Selected ₹0 Architecture Stack

All services run inside `docker compose -f docker-compose.yml -f docker-compose.prod.yml` on one Oracle Cloud Always Free Linux VM:

1. **TLS Reverse Proxy (`caddy:2-alpine`):** Configured via [deploy/Caddyfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/deploy/Caddyfile) for a single hostname (`HARVIK_DOMAIN`, e.g., `meet.<company-domain>`):
   - `/api/*`, `/token`, `/logout`, `/health/*`, `/ws/*` → `backend:8000`
   - `/livekit/*` (`handle_path` strips `/livekit` prefix) → `livekit:7880`
   - All other routes → `frontend:80`
2. **Frontend Static Edge (`nginx:alpine` + Vite bundle):** Built from [frontend/Dockerfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/Dockerfile) with empty `VITE_API_URL` and `VITE_WS_URL` (same-origin `/api/*` and `wss://<HARVIK_DOMAIN>/ws/*`) and `nginx.conf` security headers + `try_files $uri $uri/ /index.html` SPA fallback.
3. **Backend API & Workers (`backend/Dockerfile`):** FastAPI + Alembic (`0004_phase6_audit`), Argon2id auth, `PyJWT`, Redis Pub/Sub WebSocket fan-out, and local private file uploads (`/app/storage`).
4. **PostgreSQL (`postgres:15-alpine`):** Durable storage (`postgres_data` Docker volume, internal network only).
5. **Redis (`redis:7-alpine`):** Ephemeral cache, rate limiting, presence, and Pub/Sub (`--requirepass`, internal network only).
6. **LiveKit Media SFU (`livekit/livekit-server:v1.14.1`):** Uses [livekit/livekit.prod.yaml](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/livekit/livekit.prod.yaml) (`rtc.tcp_port: 7881`, `rtc.udp_port: 7882`, `rtc.use_external_ip: true`), with port `7880` kept internal behind Caddy `/livekit/*`.
7. **Optional TURN Relay (`coturn/coturn:4.6-alpine`):** `--profile turn`, host network (`3478/udp`, `3478/tcp`, `5349/tcp`).

---

## 2. Topology & Network Boundaries

```text
Employee / Admin Browser (HTTPS + WSS + WebRTC)
  │
  └──► https://<HARVIK_DOMAIN> (Single DNS A Record -> Oracle VM Public IP)
          │
          ├── Ingress Open: 80/tcp, 443/tcp+udp (Caddy), 7881/tcp, 7882/udp (LiveKit RTC)
          ├── Ingress Blocked: 5432 (Postgres), 6379 (Redis), 8000 (FastAPI), 7880 (LiveKit API)
          │
          └──► Caddy 2 (deploy/Caddyfile)
                  ├── /                          ──► frontend:80 (Nginx + React/Vite dist/)
                  ├── /api/*, /token, /logout, /health/*, /ws/* ──► backend:8000
                  └── /livekit/*                 ──► livekit:7880 (WSS signaling)

          └──► Docker Bridge Network: harvik_space_net (Internal Only)
                  ├── backend:8000 ◄──► postgres:5432 (volume: postgres_data)
                  ├── backend:8000 ◄──► redis:6379    (password auth, volume: redis_data)
                  ├── backend:8000 ───► /app/storage  (volume: backend_storage)
                  └── backend:8000 ───► livekit:7880  (token authority)
```

---

## 3. Component Readiness Matrix

| Component | Source / Config File | Repo Readiness | Live Cloud Status |
|---|---|---|---|
| Base + Prod Docker Compose | `docker-compose.yml`, `docker-compose.prod.yml` | **PASS (`config --quiet`)** | **BLOCKED** (needs OCI VM) |
| Caddy Single-Origin Proxy | `deploy/Caddyfile` | **PASS** | **BLOCKED** (needs VM + DNS `A` record) |
| Frontend Nginx SPA Container | `frontend/Dockerfile`, `frontend/nginx.conf` | **PASS (`vite build` + CSP)** | **BLOCKED** (needs VM deploy) |
| LiveKit Prod NAT Config | `livekit/livekit.prod.yaml` (`v1.14.1` ARM64/x86_64) | **PASS** | **BLOCKED** (needs VM public IP + UDP 7882) |
| VM Firewall Bootstrap | `deploy/setup_oracle_vm.sh` | **PASS** | **BLOCKED** (needs SSH to OCI VM) |
| TURN Relay (`coturn`) | `deploy/coturn.conf.example` (`--profile turn`) | **Ready** | **NOT TESTED** in restrictive corporate NAT |
