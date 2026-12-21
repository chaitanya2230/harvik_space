# Harvik Space — Future Scaling & Spending Register (Planning Only)

> **STRICT POLICY:** Approved active spend is **₹0/month**. No paid plan, trial with automatic billing, or Pay-As-You-Go upgrade may be activated without explicit owner approval.  
> **Reference Date:** `2026-12-20` (Exchange rate reference used where third-party pricing is USD/EUR: ~₹92.20/USD, ~₹98.55/EUR. Unverified vendor pricing or taxes are marked **`TO BE VERIFIED`**).

---

## 1. Future Spending & Upgrade Register

| Component | Current ₹0 Baseline (Option 1) | Upgrade Trigger Threshold | Upgrade Candidate | Est. Monthly Cost (INR) | Migration Complexity | Owner Approval |
|---|---|---|---|---|---|---|
| **Dedicated Frontend Edge** | Caddy + Nginx inside OCI VM (`₹0`) | High global static traffic saturates VM NIC, or dedicated global CDN SLA desired | **Vercel Pro** (if Vercel remains preferred) or alternative commercial-permitted CDN | `TO BE VERIFIED` (Vercel Pro starts at $20/mo/seat -> ~₹1,844/mo/seat excl. GST/forex; verify current pricing) | Low (`VITE_API_URL` / `VITE_WS_URL` already supported) | **NOT APPROVED** (₹0 active) |
| **Dedicated Backend / Media VM** | Single OCI Always Free `VM.Standard.A1.Flex` (`2 OCPU / 12 GB RAM`) | Sustained CPU >75% during 20–50 user meetings, or OCI `OUT_OF_HOST_CAPACITY` blocks launch permanently | Dedicated 4–8 vCPU Linux VPS / OCI PAYG node for LiveKit | `TO BE VERIFIED` (Verify official Hetzner / OCI PAYG India rates + 18% GST at purchase time) | Low (move `livekit` service to separate VM and update `LIVEKIT_URL` / `LIVEKIT_PUBLIC_URL`) | **NOT APPROVED** |
| **PostgreSQL** | `postgres:15-alpine` inside OCI VM | High write latency, >150 GB DB size, or automated HA standby/PITR requirement | Managed PostgreSQL or dedicated DB VM | `TO BE VERIFIED` | Medium (`pg_dump`/`pg_restore` cutover + `POSTGRES_HOST`) | **NOT APPROVED** |
| **Redis** | `redis:7-alpine` inside OCI VM | Multi-instance backend HA requiring clustered Redis | Dedicated / managed Redis | `TO BE VERIFIED` | Low (`REDIS_HOST`) | **NOT APPROVED** |
| **TURN Relay** | Optional `--profile turn` (`coturn`) on OCI VM | >10% remote employees behind strict corporate UDP-blocking firewalls | Dedicated `coturn` relay VM | `TO BE VERIFIED` | Low | **NOT APPROVED** |
| **Private File Storage** | `backend_storage` Docker volume on VM 200 GB disk | File uploads approach 150 GB of VM disk quota or backend scales horizontally | Private S3-compatible object storage (`S3StorageAdapter` already exists in `backend/app/storage.py`) | `TO BE VERIFIED` | Low–Medium (`STORAGE_TYPE=s3` + file sync) | **NOT APPROVED** |
| **Backups & Monitoring** | `cron` `pg_dump` + workstation `scp`; `docker logs` + `/health/` | Automated offsite retention & 24/7 alert paging required | Encrypted off-site object storage + self-hosted Prometheus/Grafana | `₹0` software / `TO BE VERIFIED` storage | Low | **NOT APPROVED** |

---

## 2. Growth Evolution Path (50 -> 500+ Staff)

1. **50–100 employees (Current Target):** Single-origin OCI Always Free VM (`docker-compose.yml` + `docker-compose.prod.yml`) serving 5–20 person meetings comfortably; verify real load before large 50+ video town halls.
2. **100–250 employees:** Split **LiveKit + `coturn`** onto a dedicated 4–8 vCPU Linux VM while keeping Nginx/FastAPI/Postgres/Redis on the app VM.
3. **250–500 employees:** Migrate `backend_storage` to private S3-compatible storage (`STORAGE_TYPE=s3`), run multiple FastAPI workers behind Caddy/LB using Redis Pub/Sub, and add `PgBouncer`.
4. **500+ employees:** Multi-node LiveKit cluster, HA managed PostgreSQL with PITR, automated Prometheus/Alertmanager monitoring, and scheduled DR failover drills.
