# Harvik Space — Production Security Checklist (Option 1)

Every control below distinguishes verified repository implementation/scans from deployment gates that remain blocked pending OCI VM provisioning.

---

## 1. Repository & Dependency Security (Verified Baseline)

| Control | Evidence / Current State | Status |
|---|---|---|
| JWT signing library | Migrated from `python-jose` to `PyJWT[crypto]==2.15.1` (`backend/app/auth.py`, `livekit.py`, `websocket.py`) | **PASS** |
| Backend CVE audit | `python -m pip_audit -r backend/requirements.txt` -> `No known vulnerabilities found` (`fastapi==0.168.3`, `starlette==1.11.2`, `python-multipart==0.0.37`, `aiohttp==3.14.5`, `anyio==4.16.0`, `cryptography==51.0.1`) | **PASS** |
| Frontend runtime CVE audit | Removed `react-bootstrap`; `react-router-dom@^7.18.8`; `npm audit --omit=dev` -> `0` production advisories (`17` dev-only tooling advisories remain in `vitest`/`vite`/`eslint`) | **PASS** |
| Secret hygiene in Git | `.env`, `.env.test`, `TEST_ACCOUNT_CREDENTIALS.md`, `deploy/coturn.conf` excluded in `.gitignore` | **PASS** |
| Security response headers | Caddy ([deploy/Caddyfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/deploy/Caddyfile)) sets HSTS (`max-age=31536000; includeSubDomains`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`; FastAPI (`main.py`) & Nginx ([frontend/nginx.conf](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/nginx.conf)) enforce `Permissions-Policy`, CSP, and security headers | **PASS** |

---

## 2. Application & Single-VM Infrastructure Controls

- **Startup Secret Guard:** `Settings.validate_production_secrets()` (`backend/app/config.py`) fails startup in `production` if `SECRET_KEY` or `LIVEKIT_API_SECRET` is `<32` chars or matches default placeholders, or if `POSTGRES_PASSWORD` uses a default placeholder.
- **Database, Cache & Signaling Isolation (`docker-compose.prod.yml`):**
  - `postgres` (`5432`), `redis` (`6379`), `frontend` (`3000`), and `backend` (`8000`) use `ports: !reset []` so zero internal database/API ports bind publicly on the VM.
  - `livekit` uses `ports: !override` to publish **only** `7881/tcp` and `7882/udp`; raw `7880` stays internal behind Caddy `/livekit/*` TLS.
  - `redis` requires password authentication (`--requirepass`).
- **RBAC, IDOR & File Security:** Server-side role checks, membership validation for meetings/chats/files, filename sanitization, content/extension allowlists (`25 MB` cap), Redis brute-force rate limits, and Argon2id password hashing.
- **VM SSH Hardening (Manual Prerequisite on OCI VM):**
  - Restrict OCI VCN `TCP/22` to admin IP CIDR only and keep `PasswordAuthentication no` in `/etc/ssh/sshd_config`.
  - Confirm `CORS_ORIGINS=https://<HARVIK_DOMAIN>` and `LIVEKIT_PUBLIC_URL=wss://<HARVIK_DOMAIN>/livekit` in VM `.env` (never localhost).

---

## 3. Pre-Go-Live Verification Gate (**BLOCKED** Until VM & DNS Are Live)

- [ ] Confirm external port scan shows only `80/tcp`, `443/tcp+udp`, `7881/tcp`, `7882/udp` (plus IP-restricted `22/tcp`) open on `<ORACLE_VM_PUBLIC_IP>`.
- [ ] Verify valid TLS certificate and same-origin `https://` + `wss://` WebSocket upgrade + `/livekit/*` signaling.
- [ ] Execute negative RBAC, IDOR, unauthorized WS upgrade, and file upload rejection checks against `https://<HARVIK_DOMAIN>`.
