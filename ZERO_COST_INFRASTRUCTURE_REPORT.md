# ZERO_COST_INFRASTRUCTURE_REPORT.md

**Report Date:** 2026-12-20  
**Business Constraint:** Strictly `₹0` deployment budget — zero paid hosting, zero paid managed DB/Redis/LiveKit/TURN/storage, and zero credit-card trials with automatic billing exposure.

---

## 1. Full-Stack `₹0` Infrastructure Evaluation Matrix

Every external service claim below was verified against current free-tier policies:

| Service / Layer | Evaluated Option | Free Status (`₹0` / No Card?) | Hard Limits & Technical Constraints | Suitability for `harvik_space` | Verification |
|---|---|---|---|---|---|
| **Frontend Static Hosting** | **Cloudflare Pages** | **Permanent Free / No Card** (commercial use allowed) | Unlimited static bandwidth, 500 builds/mo, 1 concurrent build, Workers Functions capped at 100k req/day | **Viable (Frontend SPA only)** — cannot host FastAPI/WS/LiveKit/Postgres | Verified via policy check; local Nginx SPA build verified (`dist/`) |
| **Frontend Static Hosting** | **Vercel Hobby** | **No Card / Hard Caps** (pauses at limit) | **Prohibits commercial/business use** under Hobby Terms (100 GB/mo); Harvik Technologies workplace app requires Pro (`$20/mo`) | **Not Compliant** for commercial company deployment under `₹0` | Verified via Vercel Fair Use policy check |
| **Backend + WebSockets** | **Render Free Web Service** | **No Card / Suspends on limit** | **Spins down after 15 min inactivity** (breaks persistent `/ws/chat`), **no raw UDP** (cannot run LiveKit), free Postgres expires in 30 days | **Unsuitable** for persistent WS + LiveKit + durable DB | Verified via Render policy check |
| **Backend + Media VM** | **Fly.io / Koyeb / Oracle Always Free** | **Card Required** (Oracle verifies identity with card; Koyeb places `$29` auth hold; Fly requires card for ongoing free plan) | Violates strict zero-card / zero-billing-exposure constraint unless owner supplies a corporate verification card manually | **Blocked** under strict no-card constraint | Verified via provider policy checks |
| **Complete 5-Service Stack** | **Self-Hosted Docker Compose on Existing Company Hardware / Linux Host** (`Nginx` + `FastAPI` + `LiveKit v1.14.1` + `PostgreSQL 15` + `Redis 7` + `coturn` + Local Private Storage) | **₹0 / No Card / Commercial Allowed** | Bounded only by company hardware CPU, RAM, and symmetric ISP bandwidth (`4–8` vCPUs, `>= 100–250 Mbps` needed for 50–100 media participants; public IP + DNS + Let's Encrypt TLS needed for external access) | **Recommended Strict `₹0` Architecture** | `docker-compose.yml` validated & rebuilt; local stack verified (`200` on `:3000/` and `/health/*`) |
| **Optional Free DB / Cache Split** | **Neon PostgreSQL Free + Upstash Redis Free** | **No Card / Permanent Free** | Neon: 1 GB/project storage, 100 CU-hours/mo, scales to zero after 5m idle. Upstash: 250 MB, 500k cmds/mo, 10 GB bandwidth/mo | **Viable only as supplemental prototype DB/Redis**; still requires a persistent Linux host for FastAPI + LiveKit SFU UDP | Verified via provider free-tier limits |

---

## 2. Verified Local Container & Database Recovery Status

1. **Docker Compose Configuration (`docker-compose.yml`):**
   - Validated with `docker compose --env-file .env.example config --quiet` (exit `0`).
   - Added safe dev fallback syntax (`${SECRET_KEY:-...}`, `${LIVEKIT_API_KEY:-...}`, `${LIVEKIT_API_SECRET:-...}`) so partial dev `.env` files do not inject empty strings, while `ENVIRONMENT=staging`/`production` enforces `>= 32`-character non-default secrets at startup (`validate_production_secrets()`).
2. **Container Runtime Verification (`harvik_space`):**
   - Resolved pre-existing `harvik_space-frontend-1` crash loop, stamped/upgraded pre-existing `harvik_space-postgres-1` schema from Phase 4 to `0004_phase6_audit` without data loss, and recreated `redis` with password enforcement.
   - Verified via Nginx reverse proxy:
     - `http://127.0.0.1:3000/` -> `200`
     - `http://127.0.0.1:3000/health/` -> `200` (`{"status":"ok","service":"harvik_space"}`)
     - `http://127.0.0.1:3000/health/db` -> `200` (`{"status":"healthy","database":"postgresql"}`)
     - `http://127.0.0.1:3000/health/redis` -> `200` (`{"status":"healthy","cache":"redis"}`)
3. **Database Backup & Restore Drill (`pg_dump` + `psql`):**
   - Verified clean backup and restore into `harvik_restore_check` with exact row parity (`105|33|702` across `users|meetings|audit_logs`).

---

## 3. Honest Deployment Blockers & Owner Prerequisites

Because no public zero-card free cloud PaaS provides always-on WebSockets + raw UDP media forwarding + durable storage for a commercial organization:
- **External Cloud Hosting, TLS Domain, `coturn` TURN/TLS, and S3 Bucket:** **BLOCKED** in this local environment.
- **To Deploy Externally at `₹0`:** Provision an existing Harvik Technologies Linux host/VM with public IP + DNS + free Let's Encrypt TLS (Caddy/Nginx), open `80/tcp`, `443/tcp`, `7881/tcp`, `7882/udp`, and `3478/udp` (for self-hosted `coturn`), set `ENVIRONMENT=production` with strong `>= 32`-char secrets in `.env`, run `docker compose up -d --build`, and re-run `capacity_verify.py` remotely to certify `< 1%` media loss at 50–100 participants.
