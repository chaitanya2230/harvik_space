# DEPENDENCY_SECURITY_REMEDIATION_REPORT.md

**Report Date:** 2026-12-20  
**Scope:** Fresh dependency vulnerability audits and safe remediation across backend (`backend/requirements.txt`) and frontend (`frontend/package.json` / `package-lock.json`).

---

## 1. Initial Audit Findings (Pre-Remediation)

### 1.1 Backend (`python -m pip_audit -r backend/requirements.txt`)
Initial scan against pinned `backend/requirements.txt` reported **21 known vulnerabilities in 6 packages** (plus transitive host findings in `aiohttp==3.14.3`, `anyio==4.10.0`, `cryptography==46.0.5`):

| Package | Initial Pin | Severity / Advisories | Fix Available |
|---|---|---|---|
| `python-jose` | `3.3.0` | `PYSEC-2024-232`, `PYSEC-2024-233`, `PYSEC-2025-185`, `PYSEC-2026-4298` | No upstream fix for `PYSEC-2026-4298`; replace with `PyJWT[crypto]` |
| `ecdsa` (via `python-jose`) | `0.19.2` | `PYSEC-2026-1325` | Eliminated by removing `python-jose` |
| `starlette` (via `fastapi==0.110.0`) | `0.36.3` | `PYSEC-2026-161`, `248`, `249`, `1941`, `1943`, `2280`, `2281` | Upgrade `fastapi` & `starlette >= 1.3.1` (resolved `1.11.2`) |
| `python-multipart` | `0.0.9` | `PYSEC-2026-1851`, `1852`, `3036..3040` | `>= 0.0.31` (resolved `0.0.37`) |
| `python-dotenv` | `1.0.0` | `PYSEC-2026-2270` | `>= 1.2.2` (resolved `1.2.4`) |
| `pytest` | `7.4.3` | `PYSEC-2026-1845` | `>= 9.0.3` (resolved `9.2.0`) |
| `aiohttp`, `anyio`, `cryptography` (host/transitive) | `3.14.3` / `4.10.0` / `46.0.5` | `PYSEC-2026-4365..4400`, `4024..4025`, `35..36`, `3552..3554` | `aiohttp==3.14.5`, `anyio==4.16.0`, `cryptography==51.0.1` |

### 1.2 Frontend (`npm audit --omit=dev` and `npm audit`)
- **Production (`npm audit --omit=dev`):** **2 vulnerabilities (1 moderate, 1 high)** in `react-router` / `react-router-dom@^6.25.0` (`GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w`, `GHSA-x8j4-g9rr-8j87`).
- **Unused runtime package:** `react-bootstrap@^2.10.10` and `@types/react-bootstrap@^1.0.1` were listed in `package.json` with zero imports in `frontend/src/`.
- **Dev-only (`npm audit`):** 17 advisories inside dev/test tooling (`vitest`/`@vitest/mocker`/`tinypool`, `vite`/`esbuild`, `eslint`/`glob`/`minimatch`).

---

## 2. Remediations Applied

1. **Replaced `python-jose[cryptography]` with `PyJWT[crypto]==2.15.1`:**
   - Updated [auth.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/auth.py), [livekit.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/livekit.py), and [websocket.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/websocket.py) to use `jwt` (`PyJWT`) and `jwt.exceptions.PyJWTError` with explicit `algorithms=[settings.algorithm]` (and `issuer=settings.livekit_api_key` in `livekit.py`).
   - Removed `python-jose` (and transitive `ecdsa`) completely from [backend/requirements.txt](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/requirements.txt).
2. **Upgraded Backend Dependencies Safely ([backend/requirements.txt](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/requirements.txt)):**
   - `fastapi==0.168.3`, `starlette==1.11.2`, `uvicorn[standard]==0.35.0`, `anyio==4.16.0`, `sqlalchemy==2.0.59`, `alembic==1.20.1`, `psycopg2-binary==2.9.10`, `aiohttp==3.14.5`, `pydantic==2.11.9`, `pydantic-settings==2.16.4`, `python-dotenv==1.2.4`, `argon2-cffi==25.1.0`, `PyJWT[crypto]==2.15.1`, `cryptography==51.0.1`, `python-multipart==0.0.37`, `email-validator==2.3.0`, `pytest==9.2.0`, `pytest-asyncio==1.5.0`, `httpx==0.28.1`, `structlog==26.1.0`, `pip-audit==2.10.1`.
3. **Upgraded Frontend Production Dependencies ([frontend/package.json](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/frontend/package.json)):**
   - Uninstalled unused `react-bootstrap` and `@types/react-bootstrap` (`removed 26 packages`).
   - Upgraded `react-router-dom` from `^6.25.0` to `^7.18.8`.
   - Retained `vite@5.4.21`, `vitest@2.1.8`, and `eslint@8.57.1` intentionally because `npm audit fix --force` warns of breaking major upgrades (including `eslint@9` flat config and `vite@6`/`vitest@4` engine constraints against CI's Node `20`). None of these dev-only packages are bundled into `frontend/dist/`.

---

## 3. Post-Remediation Verification Evidence

| Check | Command | Expected | Actual Output | Status |
|---|---|---|---|---|
| **Backend CVE Scan** | `python -m pip_audit -r backend/requirements.txt` | 0 known CVEs | `No known vulnerabilities found` (exit `0`) | **PASS** |
| **Backend Code & Tests** | `ruff check`, `mypy app`, `pytest tests/ -v` (`RUN_LIVE_INFRA_TESTS=1`) | Clean pass after `PyJWT` & `fastapi` upgrades | `All checks passed!`, `0` mypy issues, `89 passed` | **PASS** |
| **Frontend Prod CVE Scan** | `cd frontend && npm audit --omit=dev` | 0 production CVEs | `found 0 vulnerabilities` (exit `0`) | **PASS** |
| **Frontend Build & Tests** | `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` | Clean build/tests on `react-router-dom@7` | `0` lint/TS errors, `11/11` Vitest passed, `dist/` built | **PASS** |
| **Frontend Dev-Only Scan** | `cd frontend && npm audit` | Documented dev-only status | `17 vulnerabilities (14 moderate, 3 critical)` strictly in `vitest`/`tinypool`/`esbuild`/`eslint` dev-tooling | **PARTIAL (Dev-only)** |
| **Docker Image Rebuild** | `docker compose build frontend backend` | Clean image builds from updated lockfiles | Built `harvik_space-frontend:latest` & `harvik_space-backend:latest` | **PASS** |
