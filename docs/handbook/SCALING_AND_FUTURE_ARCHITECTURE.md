# SCALING_AND_FUTURE_ARCHITECTURE.md

**Current Stage:** 50–100 registered employees; typical meetings 5–20 participants (`0%` packet loss verified locally up to 25 media participants; `100/100` concurrent API join bursts verified).

---

## 1. Growth Roadmap by Employee Headcount

| Headcount Tier | Expected Concurrency | Architectural Evolution | Trigger Condition |
|---|---|---|---|
| **50–100 Employees** *(Current Target)* | 1–3 small meetings (5–20), occasional all-hands (50–100) | Single Linux host (`4–8` vCPU, `8–16 GB` RAM, `>= 100–250 Mbps`), `docker-compose.yml` + `docker-compose.prod.yml`, `coturn` `--profile turn`, daily `pg_dump` backups | Default `₹0` company-hardware deployment |
| **100–250 Employees** | Multiple simultaneous rooms, 50–100+ all-hands | Separate **LiveKit + coturn** onto a dedicated media Linux VM (`8` vCPU, `>= 500 Mbps`) away from FastAPI/Postgres; run `2–4` Uvicorn workers behind Caddy/Nginx (Redis Pub/Sub `harvik:ws:events` already supports multi-worker WS fan-out); move file uploads to S3-compatible object storage (`STORAGE_TYPE=s3`) | LiveKit container CPU consistently `> 70%` or local disk `> 70%` |
| **250–500 Employees** | 10+ concurrent rooms, heavier chat/notification volume | Managed or dedicated PostgreSQL with **PgBouncer** connection pooling + automated point-in-time recovery (PITR) WAL archiving; dedicated Redis with persistence (`AOF`) for session/revocation durability; Prometheus + Grafana metrics scraping LiveKit `/metrics` & FastAPI | DB pool wait times > `50ms` or meeting start bursts exceeding single-node Postgres |
| **500+ Employees** | High concurrency, multi-region teams, large single rooms (`> 100`–`300`+) | Multi-node LiveKit SFU cluster coordinated via Redis (`livekit.yaml` Redis cluster config) + geo-distributed `coturn` relays; PostgreSQL primary + read replica; offloaded background worker queue (notifications/cleanup/AV scanning); optional SSO/OIDC & recording/transcription (requires explicit policy approval per `AGENTS.md` §4.8) | Single LiveKit node egress/CPU saturation or cross-region RTT `> 150ms` |

---

## 2. Why Current Code Is Already Scaling-Ready

- **Pagination & Simulcast:** `VideoGrid.tsx` renders at most `PAGE_SIZE = 9` video tiles per page with `adaptiveStream: true`, `dynacast: true`, and `simulcast: true` in `MeetingRoomPage.tsx`, keeping browser CPU/downlink bounded even in 100-person rooms.
- **Cross-Worker WebSockets:** `backend/app/websocket.py` + `redis_client.py` already use Redis Pub/Sub (`harvik:ws:events`), allowing multiple FastAPI workers without breaking real-time chat/notifications.
- **Pool Discipline:** `auth.py` and `meetings.py` release SQLAlchemy connections promptly (`db.expunge`/`db.rollback`), verified across `100/100` concurrent `/token` + `/join` bursts (`2.365s`, `0` pool timeouts).
