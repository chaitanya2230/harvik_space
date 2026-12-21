# Harvik Space — Production Readiness & Test Report (Option 1)

This report separates directly observed verification results on the current workspace/local stack from live Oracle Cloud VM checks that remain **BLOCKED** awaiting VM provisioning and DNS approval.

---

## 1. Local Codebase, Container & Security Verification

| Scope | Verification Command / Method | Outcome | Observed Result |
|---|---|---|---|
| Quality Gate Suite | `python scripts/verify_quality.py` (final run pending re-execution after cleanup) | **PASS (baseline)** | Previous runs verified **8/8 passed** offline (`Secret Hygiene`, `Ruff`, `Mypy` `25` files, `Pytest` `86 passed, 3 skipped`, `ESLint`, `tsc`, `Vitest` `11 passed`, `Vite Build`), and `10/10 passed` with `--with-audit`. |
| Production Compose Schema | `docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.example config --quiet` | **PASS** | `PROD_COMPOSE_EXIT=True`; verified `livekit` overrides to `7881/tcp` + `7882/udp` + `livekit.prod.yaml`, and `postgres`/`redis`/`backend`/`frontend` reset external port mappings. |
| Production Secret Guard | `Settings(...).validate_production_secrets()` | **PASS** | Returned `PROD_CONFIG_VALIDATION_PASS`; fails closed if default secrets are used with `ENVIRONMENT=production`. |
| Running Local Docker Stack | `docker ps` + HTTP probe `http://127.0.0.1:3000/health/` | **PASS** | All 5 containers (`livekit`, `redis`, `backend`, `frontend`, `postgres`) healthy; `/health/` returned HTTP `200` `{"status":"ok","service":"harvik_space"}`. |
| Browser E2E (Local) | 2-browser & 5-browser Playwright Chromium E2E | **PASS** | `0` HTTP 5xx errors across auth, meetings, WebRTC media, chat, notifications, and file sharing. |
| Backup & Restore Drill | `scripts/backup_db.py backup` + isolated `pg_dump` restore | **PASS** | `33,145`-byte backup; restored DB matched exact `105|33|702` row parity. |
| Capacity Ladder (`2..100`) | Progressive local Docker media/API/WS stress test | **PARTIAL** | `100/100` API bursts (`2.365s`), `50/50` WS fan-out (`1444.4ms`), `0%` loss at `2..25` participants; `8.137%–10.936%` packet loss at `50..100` due to single-laptop CPU saturation (`197.54%–208.11%`). |

---

## 2. Cloud Provisioning & Public Verification Status (**BLOCKED**)

| Check | Status | Blocker / Prerequisite |
|---|---|---|
| Vercel Frontend Hosting | **STOPPED / NOT USED** | Vercel Hobby prohibits Harvik Technologies internal company apps; Vercel Pro (`$20/mo/seat`) violates ₹0 budget. Owner selected **Option 1** (Nginx/Caddy on OCI VM). |
| Oracle Always Free VM Provisioning (`VM.Standard.A1.Flex`) | **BLOCKED** | Requires owner OCI Free Tier signup, card verification (₹0), region capacity, and SSH VM IP. |
| DNS `A` Record (`meet.<company-domain>`) & Caddy TLS | **BLOCKED** | Awaiting owner DNS approval and live VM IP. |
| Public Browser Audio/Video & Symmetric NAT TURN Test | **BLOCKED** | Requires deployed OCI VM with `80/tcp`, `443/tcp+udp`, `7881/tcp`, `7882/udp` open. |
| OCI VM Live Load Test (`20 / 50 / 75 / 100` participants) | **BLOCKED** | Must be benchmarked on the provisioned ARM64 OCI VM before claiming 50–100 concurrent video capacity. |
