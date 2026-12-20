# KNOWN_ISSUES_AND_LIMITATIONS.md

**Report Date:** 2026-12-20  
**Purpose:** Honest accounting of verified system limits, blocked external checks, and remaining trade-offs under the strict `₹0` constraint.

---

## 1. Meeting Capacity & Media Infrastructure Limitations

1. **Single-Host Media CPU Saturation at 50–100 Participants (`PARTIAL`):**
   - Control plane (`POST /api/meetings/token` + `/join`) passed **100/100** concurrent bursts (`2.365s`, `0` errors) and **50/50** WebSocket chat fan-out (`1444.4ms`).
   - LiveKit media forwarding achieved **0% packet loss** through **25 concurrent participants** (`150/150` tracks, `36.7 mbps`, `136.01%` CPU).
   - At **50, 75, and 100 participants**, running LiveKit SFU and `livekit-cli perf load-test` (9 simultaneous simulated video encoders + up to 70 subscribers) on the same Windows laptop saturated Docker Desktop CPU at **197.54%–208.11%**, causing **8.294%**, **10.936%**, and **8.137%** subscriber packet loss respectively (`0` subscriber connection errors).
   - **Required to Certify 50–100 Media Quality:** Dedicated Linux host/VM (`4–8` vCPUs, `>= 100–250 Mbps` symmetric bandwidth) separated from load clients, re-tested remotely with `capacity_verify.py`.
2. **TURN / Symmetric NAT Traversal (`BLOCKED` Locally):**
   - Open-source `coturn` TURN/TLS (`3478/udp`, `443/tcp`) cannot be verified end-to-end without a public IP, DNS domain, and TLS certificates in this `₹0` local environment.
3. **5-Browser vs. 100-Browser GUI Coverage:**
   - Real Chromium WebRTC testing was executed across 5 simultaneous isolated Playwright browser contexts; `10–100` participant media tiers used LiveKit's official Go RTC load client (`livekit/livekit-cli perf load-test`).

---

## 2. Strict `₹0` Cloud Hosting & Storage Constraints

4. **External Zero-Card Free Cloud Hosting (`BLOCKED`):**
   - Verified free-tier policies: **Vercel Hobby** prohibits commercial/business use; **Render Free** sleeps after 15m (breaking WebSockets), deletes Postgres after 30 days, and lacks UDP; **Fly.io**, **Koyeb**, and **Oracle Always Free** require a credit card.
   - **Result:** No zero-card public cloud PaaS supports commercial persistent FastAPI + WebSockets + LiveKit UDP + Postgres + Redis. Production deployment requires existing Harvik Technologies hardware/Linux VM.
5. **S3-Compatible Object Storage (`BLOCKED` Locally):**
   - `S3StorageAdapter` is implemented in [storage.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/storage.py), while all local tests ran against `STORAGE_TYPE=local`. Live S3/MinIO uploads remain unverified until staging S3/MinIO credentials are provisioned.

---

## 3. Dependency & Security Trade-Offs

6. **Frontend Dev-Tooling Advisories (`PARTIAL — Dev-Only`):**
   - Runtime/production dependencies have **0 CVEs** (`pip_audit -r backend/requirements.txt` = `0`; `npm audit --omit=dev` = `0`).
   - `npm audit` reports **17 dev-only advisories** (`14 moderate, 3 critical`) inside `vitest`/`tinypool`, `vite`/`esbuild`, and `eslint`/`glob`/`minimatch` (none bundled into `dist/`), pending future major upgrades to `vite@6` / `vitest@4` / `eslint@9` alongside Node 22+.
7. **`localStorage` JWT Storage (`PARTIAL`):**
   - Auth tokens use 15-minute TTL, Redis `jti`/user revocation, and strict CSP headers in `localStorage`; migrating to `HttpOnly; SameSite=Lax` cookies + CSRF protection remains a future hardening option if required.
8. **Docker Host Port `7880` Sharing Locally:**
   - Both `docker-compose.yml` (`livekit`) and `docker-compose.test.yml` (`livekit_test`) bind host port `7880/7881/7882`. Locally, `harvik_space-frontend-1`, `backend-1`, `postgres-1`, and `redis-1` run together while `livekit_test` holds port `7880`; stop `docker-compose.test.yml` before starting `harvik_space-livekit-1` on the same workstation.
9. **MVP Out-of-Scope Features (`AGENTS.md` §4.8 / §11):**
   - AV/ClamAV malware scanning, SSO/OAuth, external calendar sync, recording, and transcription are intentionally excluded from MVP scope.
