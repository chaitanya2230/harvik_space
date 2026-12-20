# ZERO_COST_DEPLOYMENT_GUIDE.md

**Budget Constraint:** Strictly `₹0` recurring spend (zero paid subscriptions, zero credit-card trials, zero automatic billing exposure).  
**Target Scale (Initial):** 50–100 employees; typical meetings 5–20 participants.

---

## 1. Strict `₹0` Provider Evaluation Summary

| Component | Candidate | Free / No-Card Status | Limits & Why Accepted or Rejected |
|---|---|---|---|
| **Static Frontend** | **Cloudflare Pages** | Permanent Free / **No Card** | Unlimited static bandwidth, 500 builds/mo, commercial use allowed. *(Viable if frontend is split from backend; or serve via self-hosted Caddy+Nginx).* |
| **Static Frontend** | **Vercel Hobby** | No Card / Hard Caps | **Rejected for Harvik Technologies:** Vercel Fair Use Guidelines prohibit commercial/business apps on Hobby (requires Pro `$20/mo`). |
| **Backend + WS** | **Render Free** | No Card / Suspends on limit | **Rejected:** Spins down after 15m inactivity (drops `/ws/chat`), free Postgres expires in 30 days, **no raw UDP** for LiveKit. |
| **Cloud VMs** | **Fly.io / Koyeb / Oracle Always Free** | **Card Required** | **Rejected under strict no-card rule:** Oracle requires card verification; Koyeb places a `$29` auth hold; Fly.io requires a card for ongoing free plan. |
| **Free DB / Cache** | **Neon Free / Upstash Free** | Permanent Free / **No Card** | Neon: 1 GB/project, 100 CU-hr/mo (sleeps after 5m). Upstash: 250 MB, 500k cmds/mo. Useful only if paired with an always-on Linux VM for FastAPI+LiveKit. |
| **Free Object Storage** | **Backblaze B2 Free** | Permanent Free / **No Card** | **10 GB storage free**, free egress up to 3x stored data (~30 GB/mo), S3-compatible with `S3StorageAdapter`. *(Cloudflare R2 requires card).* |
| **Free STUN / TURN** | **Cloudflare STUN (`stun.cloudflare.com`) + Self-Hosted `coturn`** | Permanent Free / **No Card** | Cloudflare STUN is free & unlimited without card; Cloudflare TURN (`1,000 GB/mo`) requires a card on file, so use self-hosted `coturn` (`deploy/coturn.conf.example`). |
| **Complete 5-Service Stack** | **Self-Hosted Linux Server / Existing Company Hardware** (`docker-compose.yml` + `docker-compose.prod.yml`) | **`₹0` / No Card / Commercial OK** | **Recommended Architecture:** Full control over Caddy TLS, Nginx, FastAPI, PostgreSQL 15, Redis 7, LiveKit `v1.14.1` (`7882/udp`), `coturn`, and local/B2 storage. |

---

## 2. External Deployment Sequence (Using Existing Company Linux Host + Domain)

1. **Provision Linux Host (Ubuntu/Debian with Docker Engine + Compose v2):**
   - Minimum for 5–20 participant meetings: `2–4 vCPUs`, `4 GB RAM`, `>= 50 Mbps` symmetric NIC.
   - Recommended for 50–100 participant meetings: `4–8 dedicated vCPUs`, `8+ GB RAM`, `>= 100–250 Mbps` symmetric NIC.
2. **Configure Company DNS:**
   - Point `A`/`AAAA` record for your company subdomain (e.g., `meet.company.com`) to the Linux host's public IPv4/IPv6.
3. **Firewall Rules:**
   - Allow inbound `80/tcp` (ACME HTTP-01), `443/tcp` & `443/udp` (HTTPS/WSS), `7881/tcp` (LiveKit RTC TCP fallback), `7882/udp` (LiveKit single-port UDP media mux).
   - If enabling `--profile turn`, also open `3478/udp`, `3478/tcp`, and `5349/tcp`.
   - **Never** open `5432` (PostgreSQL) or `6379` (Redis) externally (`docker-compose.prod.yml` already strips their host port mappings).
4. **Prepare `.env` & Secrets:**
   - Copy `.env.example` to `.env`, set `HARVIK_DOMAIN`, `ENVIRONMENT=production`, `DEBUG=false`, `CORS_ORIGINS=https://<HARVIK_DOMAIN>`, `LIVEKIT_PUBLIC_URL=wss://<HARVIK_DOMAIN>/livekit`, `VITE_LIVEKIT_URL=wss://<HARVIK_DOMAIN>/livekit`, and generate `>= 32`-character random secrets for `SECRET_KEY`, `LIVEKIT_API_SECRET`, `POSTGRES_PASSWORD`, and `REDIS_PASSWORD`.
5. **Launch Stack:**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build
   ```
6. **Provision Initial Admin User & Smoke Test:**
   - Create initial `ADMIN` account inside `backend` container, log in at `https://<HARVIK_DOMAIN>/login`, verify `/admin` shows `healthy` for PostgreSQL, Redis, and LiveKit Media SFU, and test a 2+ user meeting.

> **Current Status:** Local 5-service Docker Compose stack is **verified and running** (`http://localhost:3000/`). External public deployment is **BLOCKED** pending company Linux host IP/SSH access and DNS domain ownership details.
