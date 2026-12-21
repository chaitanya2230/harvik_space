# Harvik Space — Temporary Deployment Addressing & Company Domain Migration Guide

**Architecture Selected:** Option 1 — Single Oracle Cloud Always Free Linux VM running Caddy 2, Nginx + Vite/React frontend, FastAPI + WebSockets, PostgreSQL, Redis, LiveKit SFU, and private file storage at **₹0/month**.  
**Domain Status:** No company domain is configured yet; DNS changes remain **paused** awaiting owner approval.  
**Code Portability:** Verified that `backend/app/` and `frontend/src/` contain **zero** hardcoded production domains, IP addresses, domain-scoped cookies, or fixed auth callback URLs.

---

## 1. Temporary Address Options (No Company Domain Required)

When deploying to an Oracle Cloud VM before connecting a company domain, choose between a zero-cost wildcard DNS hostname (`sslip.io` — **strongly recommended**) or raw IP access:

| Temporary Option | `HARVIK_DOMAIN` in `.env` | TLS / Browser Trust | Camera, Mic & Screen Share (`WebRTC`) | WebSockets (`wss://`) |
|---|---|---|---|---|
| **A. Temporary Hostname via `sslip.io` (Recommended)** | `<vm-ip-with-hyphens>.sslip.io` (e.g., for VM IP `A.B.C.D`, set `A-B-C-D.sslip.io`) | Automatic trusted **Let's Encrypt HTTPS** via Caddy HTTP-01 (`₹0`, zero domain registration) | **Works fully** (`window.isSecureContext === true`) | **Works (`wss://`)** |
| **B. Raw VM IP over Plain HTTP** | `:80` | None (`http://<VM_PUBLIC_IP>`) | **BLOCKED by browsers** (`navigator.mediaDevices` is disabled on insecure non-localhost HTTP origins) | Degraded (`ws://` only; no encryption) |
| **C. Raw VM IP over HTTPS** | `<VM_PUBLIC_IP>` | Caddy internal self-signed CA (unless ACME `shortlived` IP cert profile is configured & supported) | **Blocked / fails** in normal browsers until cert warning is manually bypassed on every device; strict browsers often reject self-signed `wss://` for WebSockets & LiveKit | Untrusted cert errors |

### Critical Browser Security Limitations on Raw IPs
1. **Secure Context Requirement (`HTTPS`):** Modern Chrome, Edge, Firefox, and Safari disable `navigator.mediaDevices.getUserMedia()` (camera/microphone) and `getDisplayMedia()` (screen sharing) unless the page loads over `https://` or `http://localhost` / `http://127.0.0.1`. Visiting `http://<VM_PUBLIC_IP>` over plain HTTP disables audio/video calls.
2. **Untrusted Certificates Block `wss://`:** Even if a browser lets a user click "Proceed anyway" for an HTTP page on a self-signed HTTPS IP, WebSocket connections (`/ws/chat`) and LiveKit signaling (`/livekit/*`) inside `wss://` frequently fail silently when the certificate is untrusted.
3. **Why `sslip.io` Solves This at `₹0`:** Public resolver `sslip.io` returns an `A` record matching the IP embedded in `<A>-<B>-<C>-<D>.sslip.io` with zero signup, letting Caddy fetch a real trusted Let's Encrypt certificate immediately while keeping your company domain completely unconfigured. *(Limitation: temporary `.sslip.io` hostnames are public-DNS convenience names tied to the VM IP, not branded company domains, and should only serve until the company domain is approved.)*

---

## 2. Centralized URL & Origin Configuration Map

Every origin and endpoint in `harvik_space` is driven cleanly by `.env`:

| Variable | Where Used | Temporary HTTPS Setting (`.sslip.io`) | Temporary HTTP Bare-IP Setting (Testing Only) |
|---|---|---|---|
| `HARVIK_DOMAIN` | [deploy/Caddyfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/deploy/Caddyfile) | `<A>-<B>-<C>-<D>.sslip.io` | `:80` |
| `CORS_ORIGINS` | FastAPI CORSMiddleware ([backend/app/main.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/main.py)) | `https://<A>-<B>-<C>-<D>.sslip.io` | `http://<VM_PUBLIC_IP>` |
| `LIVEKIT_PUBLIC_URL` | Returned to clients by `/api/meetings/token` ([backend/app/config.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/config.py)) | `wss://<A>-<B>-<C>-<D>.sslip.io/livekit` | `ws://<VM_PUBLIC_IP>/livekit` |
| `VITE_API_URL` | Frontend build ([frontend/src/lib/api.ts](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/src/lib/api.ts)) | `""` *(empty — same-origin `/api/*`)* | `""` *(empty — same-origin)* |
| `VITE_WS_URL` | Frontend WS ([frontend/src/lib/api.ts](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/src/lib/api.ts)) | `""` *(empty — auto `wss://` or `ws://` from `window.location.host`)* | `""` |
| `VITE_LIVEKIT_URL` | Frontend build fallback (`docker-compose.prod.yml`) | `wss://<A>-<B>-<C>-<D>.sslip.io/livekit` | `ws://<VM_PUBLIC_IP>/livekit` |

### Why No Application Code Rewrite Is Required Later
- **Authentication & Tokens:** `backend/app/auth.py` issues Bearer JWTs (`Authorization: Bearer ...`), setting **zero** domain-bound cookies (`Set-Cookie`) and **zero** hardcoded redirect/callback URLs.
- **Relative API & Auto WebSocket Origins:** Leaving `VITE_API_URL` and `VITE_WS_URL` empty makes the React app follow `window.location.origin` automatically across localhost, temporary `.sslip.io`, or a future company domain.
- **Dynamic LiveKit Signaling URL:** Joining a meeting fetches `livekit_url` dynamically from the backend (`LIVEKIT_PUBLIC_URL`).

---

## 3. Future Migration to Company Domain (Zero Code Rewrites)

When ready to adopt your company domain, approve DNS first and choose either **Path 1 (Single-Origin — Simplest)** or **Path 2 (Multi-Subdomain — Only If Required)**.

### Prerequisites Before Switching DNS
1. Add DNS **`A`** record(s) (and optional **`AAAA`** if IPv6 is enabled on OCI VCN) pointing the chosen hostname(s) to `<ORACLE_VM_PUBLIC_IP>` with **DNS-only** resolution (so WebRTC UDP `7882` reaches the VM directly).
2. Confirm OCI VCN Security List & OS firewall (`deploy/setup_oracle_vm.sh`) keep ports **`80/tcp`**, **`443/tcp+udp`**, **`7881/tcp`**, and **`7882/udp`** open so Let's Encrypt HTTP-01 can issue certificates for the new domain automatically via Caddy.

---

### Migration Path 1: Single-Origin (`meet.company.com` or `app.company.com`)
Recommended when keeping frontend, API, WebSockets, and LiveKit behind Caddy on one company hostname.

1. Create DNS `A` record: `meet.company.com` (or `app.company.com`) → `<ORACLE_VM_PUBLIC_IP>`.
2. Wait for DNS propagation (`nslookup app.company.com`).
3. Update `.env` on the Oracle VM *(comma-separate temporarily for zero-downtime cutover, then drop the `.sslip.io` entry after verification)*:
   ```dotenv
   HARVIK_DOMAIN=app.company.com
   CORS_ORIGINS=https://app.company.com
   LIVEKIT_PUBLIC_URL=wss://app.company.com/livekit
   VITE_API_URL=
   VITE_WS_URL=
   VITE_LIVEKIT_URL=wss://app.company.com/livekit
   ```
4. Reload services on the VM:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build frontend backend caddy
   ```
5. Check Caddy TLS logs (`docker compose ... logs -f caddy`) and test `https://app.company.com/health/`.

---

### Migration Path 2: Split Subdomains (`app.company.com` + `api.company.com` + `meet.company.com` — Only If Required)
Use this only if internal network policies or future scaling require separate hostnames for UI (`app.`), API/WS (`api.`), and LiveKit signaling (`meet.`).

1. Approve and create DNS `A` records pointing to `<ORACLE_VM_PUBLIC_IP>` (or separate LiveKit VM IP if scaled later):
   - `app.company.com` → Frontend UI (`frontend:80`)
   - `api.company.com` → FastAPI REST & `/ws/*` (`backend:8000`)
   - `meet.company.com` → LiveKit WebSocket signaling (`livekit:7880`) + WebRTC UDP `7882` / TCP `7881`
2. Enable the commented multi-host block at the bottom of [deploy/Caddyfile](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/deploy/Caddyfile) (replacing placeholder site labels with your approved hostnames) so Caddy provisions independent Let's Encrypt certificates for all three hosts.
3. Update `.env` on the VM (configuration change only — zero React/FastAPI code edits):
   ```dotenv
   CORS_ORIGINS=https://app.company.com
   LIVEKIT_PUBLIC_URL=wss://meet.company.com
   VITE_API_URL=https://api.company.com
   VITE_WS_URL=wss://api.company.com
   VITE_LIVEKIT_URL=wss://meet.company.com
   ```
   *(Note: If you later proxy `meet.company.com` at root path `/` directly to `livekit:7880` as shown in the split-host block of `deploy/Caddyfile`, omit `/livekit` from `LIVEKIT_PUBLIC_URL` and `VITE_LIVEKIT_URL`.)*
4. Rebuild and restart `frontend`, `backend`, and `caddy`:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build frontend backend caddy
   ```

---

## 4. Rollback Plan

If DNS propagation or TLS issuance stalls on the new company domain:
1. Revert `.env` (`HARVIK_DOMAIN`, `CORS_ORIGINS`, `LIVEKIT_PUBLIC_URL`, `VITE_LIVEKIT_URL`) back to the prior temporary `<VM-IP>.sslip.io` values.
2. Re-run `docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build frontend backend caddy` (zero database or storage impact).
