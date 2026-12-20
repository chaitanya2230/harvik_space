# KNOWN_ISSUES_AND_LIMITATIONS.md

**Report Date:** 2026-12-20  

---

## 1. Deployment & Infrastructure Limitations (`₹0` Constraint)

1. **External Public Deployment (`BLOCKED` Locally):**
   - No external company Linux host IP, SSH access, DNS domain, or Cloudflare/B2 account credentials exist in this environment.
   - Public zero-card PaaS options (`Vercel Hobby`, `Render Free`) are unsuitable due to commercial-use restrictions, 15-minute sleep (breaking WebSockets), 30-day DB expiry, and lack of raw UDP for LiveKit. External deployment requires an authorized Harvik Technologies Linux server/VM + public DNS + TLS (`docker-compose.prod.yml`).
2. **TURN / Symmetric NAT Traversal (`BLOCKED` Locally):**
   - `coturn` (`deploy/coturn.conf.example`, `--profile turn`) requires a public IP, DNS record, and TLS certificates to verify restrictive corporate firewall traversal end-to-end.
3. **S3-Compatible Object Storage (`BLOCKED` Locally):**
   - `S3StorageAdapter` (`backend/app/storage.py`) is implemented, while all tests executed against `STORAGE_TYPE=local`. Live S3/Backblaze B2 verification awaits staging bucket credentials.

---

## 2. Meeting Capacity & Media Telemetry Limits

4. **Single-Host CPU Ceiling at 50–100 Participants (`PARTIAL`):**
   - Control plane (`100/100` concurrent token+join bursts in `2.365s`, `0` errors), WebSocket fan-out (`50/50` in `1444.4ms`), and LiveKit media up to **25 participants** (`0%` packet loss, `150/150` tracks) are verified clean.
   - At **50, 75, and 100 participants**, running LiveKit SFU and `livekit-cli` simulated encoders on the same Windows Docker Desktop host saturates CPU at `197.54%–208.11%`, yielding `8.294%` / `10.936%` / `8.137%` packet loss (`0` subscriber connection errors). Dedicated Linux hardware (`4–8` vCPUs, `>= 100–250 Mbps`) is required to certify `< 1%` loss at 50–100 participants.
5. **5-Browser vs. 100-Browser GUI Testing:**
   - Real Chromium WebRTC testing was executed across 5 isolated Playwright browser contexts; `10–100` participant load tiers used LiveKit's Go RTC load client (`livekit/livekit-cli perf load-test`).

---

## 3. Dependency, Security & Scope Boundaries

6. **Frontend Dev-Tooling Advisories (`PARTIAL — Dev-Only`):**
   - All runtime/production dependencies have **0 CVEs** (`pip_audit -r backend/requirements.txt`: `0`; `npm audit --omit=dev`: `0`).
   - `npm audit` reports `17` dev-only advisories in `vitest`/`tinypool`, `vite`/`esbuild`, and `eslint`/`glob`/`minimatch` (not included in `dist/`), deferred until planned major upgrades compatible with Node 22+.
7. **`localStorage` JWT Storage (`PARTIAL`):**
   - Mitigated by 15-minute TTL, Redis `jti` + user-level revocation, and CSP headers; `HttpOnly` cookie + CSRF migration remains an optional future hardening item.
8. **Local Port `7880` Sharing:**
   - `docker-compose.yml` (`harvik_space-livekit-1`) and `docker-compose.test.yml` (`harvik_test-livekit_test-1`) both bind host ports `7880/7881/7882`. Stop one before starting the other locally.
9. **Out-of-Scope MVP Features (`AGENTS.md` §4.8 / §11):**
   - ClamAV malware scanning, SSO/OAuth, external calendar sync, recording, and transcription are out of MVP scope.
