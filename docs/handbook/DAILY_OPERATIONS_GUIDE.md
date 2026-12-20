# DAILY_OPERATIONS_GUIDE.md

---

## 1. Routine Daily & Weekly Checks

1. **Container & Health Status:**
   ```bash
   docker compose ps
   docker stats --no-stream
   ```
   Verify `backend`, `postgres`, and `redis` show `(healthy)`, and `frontend`, `livekit` (and `caddy` in prod) show `Up`.
2. **HTTP Dependency Health Probes:**
   - `GET /health/` -> `{"status":"ok","service":"harvik_space"}`
   - `GET /health/db` -> `{"status":"healthy","database":"postgresql"}`
   - `GET /health/redis` -> `{"status":"healthy","cache":"redis"}`
   - `GET /api/admin/stats` (Admin UI `/admin`) -> `database_status`, `redis_status`, and `livekit_status` all `healthy`.
3. **Structured Logs Inspection:**
   ```bash
   docker compose logs --tail 100 backend livekit caddy
   ```
   `backend` logs JSON via `structlog`. Never log or share JWTs, passwords, or LiveKit secrets.
4. **Disk & Upload Storage Usage:**
   - Monitor PostgreSQL volume (`postgres_data`), `backend_storage` volume (`/app/storage`), and `backups/` directory (`df -h` and `docker system df`).

---

## 2. Routine Employee & Meeting Administration

1. **Provisioning Employees:**
   - Sign in as `ADMIN` -> navigate to `/user-management` -> create employee account with temporary >=8-char password and `EMPLOYEE` role.
   - Instruct the employee to change their password immediately under `/settings`.
2. **Disabling Departed Employees:**
   - On `/user-management`, click **Deactivate**. Backend calls `revoke_user_tokens(user_id)` in Redis so existing 15-minute JWTs are invalidated immediately, and records a `toggle_active` event in `audit_logs`.
3. **Audit Trail Review:**
   - Check `/admin` (`Recent Audit Logs`) or `GET /api/audit` for failed logins (`login_failed`), role changes (`update_role`), account toggles, user deletions, and meeting endings (`end_meeting`).

---

## 3. Dependency & Security Hygiene

- Run `python scripts/verify_quality.py --with-audit` weekly or on every PR to catch new Python or production npm advisories early.
- Rotate `SECRET_KEY` and `LIVEKIT_API_SECRET` if a compromise is suspected (`docker compose up -d --force-recreate backend livekit` — rotating `SECRET_KEY` signs out all active sessions cleanly).
