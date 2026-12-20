# MONITORING_AND_TROUBLESHOOTING.md

---

## 1. Zero-Cost Built-In Monitoring

| Signal | Endpoint / Command | Normal Output |
|---|---|---|
| **API Liveness** | `GET /health/` | `200 {"status":"ok","service":"harvik_space"}` |
| **PostgreSQL Health** | `GET /health/db` | `200 {"status":"healthy","database":"postgresql"}` (`503` on failure) |
| **Redis Health** | `GET /health/redis` | `200 {"status":"healthy","cache":"redis"}` (`503` on failure) |
| **Admin Full Overview** | `GET /api/admin/stats` or `/admin` UI | Live user/meeting/message/file counts + `database_status`, `redis_status`, `livekit_status` |
| **Container Resources** | `docker stats --no-stream` | CPU, Memory, Net I/O for `frontend`, `backend`, `livekit`, `postgres`, `redis`, `caddy` |
| **Structured JSON Logs** | `docker compose logs -f backend` | `structlog` JSON events (never logs secrets or tokens) |

---

## 2. Common Troubleshooting Runbook

1. **`backend` exits at startup with `ValueError: SECRET_KEY / LIVEKIT_API_SECRET / POSTGRES_PASSWORD ...`**
   - *Cause:* `ENVIRONMENT=staging` or `production` with a placeholder or `< 32`-char secret.
   - *Fix:* Set cryptographically random `>= 32`-char secrets in `.env` and recreate `backend` & `livekit`.
2. **`backend` fails at startup with `relation "users" already exists` during `alembic upgrade head`**
   - *Cause:* Database was initialized outside Alembic (`Base.metadata.create_all`) without `alembic_version`.
   - *Fix:* Verify existing schema revision (`docker compose exec postgres psql -U harvik_user -d harvik_space -c "\dt"`), stamp the matching baseline (`docker compose run --rm --no-deps backend alembic stamp 0002_phase3_phase4_tables`), then run `alembic upgrade head`.
3. **`/health/redis` returns `503` while `redis` container is running**
   - *Cause:* `REDIS_PASSWORD` mismatch between `.env` and the running Redis instance.
   - *Fix:* Recreate Redis (`docker compose up -d --no-deps redis`) so `--requirepass` matches `.env`. Note: FastAPI automatically falls back to bounded in-memory rate limits/revocation while `/health/redis` flags the outage.
4. **`livekit` container restarts with `Could not parse keys, it needs to be exactly, "key: secret", including the space`**
   - *Cause:* Missing space after `:` in `LIVEKIT_KEYS`.
   - *Fix:* Ensure `LIVEKIT_KEYS: "${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}"` (with space after `:`), already fixed in [docker-compose.yml](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/docker-compose.yml).
5. **WebRTC video stalls or fails on restrictive corporate Wi-Fi/NAT**
   - *Cause:* UDP `7882` blocked by firewall or symmetric NAT without TURN.
   - *Fix:* Verify firewall allows `7881/tcp` and `7882/udp`, and enable `--profile turn` (`coturn` on `3478/udp` + `5349/tcp`) with public IP and `deploy/coturn.conf`.
6. **Port `7880` conflict locally**
   - *Cause:* `harvik_test` (`docker-compose.test.yml`) and `harvik_space` (`docker-compose.yml`) both bind `7880/7881/7882`.
   - *Fix:* Stop the test stack (`docker compose -p harvik_test -f docker-compose.test.yml --env-file .env.test down`) before starting `harvik_space-livekit-1`.
