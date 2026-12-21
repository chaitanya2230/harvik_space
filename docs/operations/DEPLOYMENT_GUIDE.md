# Harvik Space — Zero-Cost Oracle Cloud Deployment Guide (Option 1)

This runbook deploys the complete `harvik_space` application (React/Vite + Nginx frontend, Caddy TLS proxy, FastAPI + WebSockets, PostgreSQL, Redis, LiveKit, and private file storage) on a single **Oracle Cloud Always Free Linux VM** at **₹0/month**.

> **Approval Gate:** Wait for owner approval before provisioning the OCI VM, modifying DNS records, or pushing Git commits. Never copy development secrets from `.env.example` into production `.env`.

---

## 1. Oracle Cloud Always Free VM Setup (Manual Prerequisite)

1. Sign in to Oracle Cloud Infrastructure (OCI) Free Tier — **do NOT click Upgrade / Pay-As-You-Go**.
   - Select home region (`ap-mumbai-1` or `ap-hyderabad-1`).
   - Create **VM.Standard.A1.Flex**: `2 OCPUs`, `12 GB RAM`, `Ubuntu 22.04` or `24.04` Minimal (`aarch64`), `100–200 GB` Boot Volume (within the 200 GB Always Free allowance).
   - If `OUT_OF_HOST_CAPACITY` occurs, retry across Availability Domains or try `1 OCPU / 6 GB` (note reduced meeting capacity).
2. Configure **OCI VCN Security List / NSG Ingress Rules**:
   - `TCP 80` from `0.0.0.0/0` (Let's Encrypt ACME HTTP-01 + HTTP->HTTPS redirect)
   - `TCP 443` & `UDP 443` from `0.0.0.0/0` (HTTPS + HTTP/3 + WSS)
   - `TCP 7881` from `0.0.0.0/0` (LiveKit ICE/TCP fallback)
   - `UDP 7882` from `0.0.0.0/0` (LiveKit WebRTC UDP media mux)
   - `TCP 22` restricted to your admin IP CIDR only
   - Optional (`--profile turn`): `UDP 3478`, `TCP 3478`, `TCP 5349`
   - **Keep `5432` (PostgreSQL), `6379` (Redis), `8000` (FastAPI), and `7880` (LiveKit raw HTTP/WS) CLOSED externally.**
3. **Temporary Address (No Company DNS Change Yet):** Use `<vm-ip-with-hyphens>.sslip.io` (for trusted Let's Encrypt HTTPS + WebRTC cam/mic) or `:80` (HTTP IP testing only — browsers block mic/camera on plain HTTP). See [DOMAIN_MIGRATION_GUIDE.md](./DOMAIN_MIGRATION_GUIDE.md) for browser limitations and later company-domain migration.

---

## 2. Deploy the Application on the Oracle VM

SSH into the VM and run:

```bash
# 1. Install Docker Engine & Docker Compose v2 (official Ubuntu Docker repository)
sudo apt-get update && sudo apt-get install -y ca-certificates curl git

# 2. Clone the approved GitHub branch
git clone <approved-github-repo-url> harvik_space
cd harvik_space

# 3. Create production .env from template (never commit .env)
cp .env.example .env
```

Edit `.env` cleanly using freshly generated `openssl rand -hex 32` secrets:
- `ENVIRONMENT=production`
- `DEBUG=false`
- `HARVIK_DOMAIN=<vm-ip-with-hyphens>.sslip.io` *(or `:80` for HTTP-only non-media smoke test; replace later with `app.company.com` or `meet.company.com`)*
- `CORS_ORIGINS=https://<vm-ip-with-hyphens>.sslip.io` *(or `http://<vm-ip>` if using `:80`)*
- `LIVEKIT_PUBLIC_URL=wss://<vm-ip-with-hyphens>.sslip.io/livekit`
- `VITE_API_URL=` *(empty — same-origin via Caddy)*
- `VITE_WS_URL=` *(empty — same-origin `/ws/*` via Caddy)*
- `VITE_LIVEKIT_URL=wss://<vm-ip-with-hyphens>.sslip.io/livekit`
- Strong unique values for `SECRET_KEY` (>=32 chars), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (>=32 chars), `POSTGRES_PASSWORD`, and `REDIS_PASSWORD`.

```bash
# 4. Open host OS firewall (iptables/firewalld) & validate merged Compose stack
chmod +x deploy/setup_oracle_vm.sh
./deploy/setup_oracle_vm.sh

# 5. Build and start all services (Caddy, Frontend/Nginx, FastAPI, LiveKit, Postgres, Redis)
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build

# 6. Verify Alembic schema migration and container health
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env ps
curl -fsS https://<vm-ip-with-hyphens>.sslip.io/health/
```

*(Because `backend/Dockerfile` executes `alembic upgrade head && exec uvicorn ...`, PostgreSQL migrations run automatically on backend startup; confirm with `docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env logs backend`.)*

---

## 3. Rollback Procedure

```bash
cd ~/harvik_space
git checkout <previous-known-good-commit>
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build
# Only run schema downgrade if verified compatible and backed up first:
# docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env exec backend alembic downgrade -1
```
