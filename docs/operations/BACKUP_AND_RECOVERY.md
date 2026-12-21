# Harvik Space — Backup & Recovery Guide (Option 1 — Oracle VM)

> **Safety Rule:** Never restore directly over live production `postgres_data` or `backend_storage` without taking a fresh pre-restore snapshot and validating dumps inside an isolated verification database first.

---

## 1. Stateful Assets on the Oracle VM (`docker-compose.prod.yml`)

| Asset | Location | Backup Method |
|---|---|---|
| PostgreSQL database (`harvik_space`) | Docker volume `postgres_data` | `pg_dump` / `scripts/backup_db.py backup` |
| Private uploaded files | Docker volume `backend_storage` (`/app/storage`) | Compressed `tar.gz` archive via `docker run --rm` |
| VM `.env` & Caddy TLS data | `~/harvik_space/.env` (encrypted off-VM copy) + `caddy_data` | Admin encrypted local storage |
| OCI Boot Volume | Oracle Always Free Block Storage (up to 5 backups) | OCI Console -> Boot Volume Backups |

*(Redis runs with `--save "" --appendonly no` for ephemeral cache/PubSub/rate limits and is rebuilt cleanly on container restart.)*

---

## 2. Scheduled Daily Backup Script (On Oracle VM)

Schedule via `crontab -e` (`0 2 * * *`):

```bash
mkdir -p ~/harvik_backups

# 1. PostgreSQL compressed dump
docker compose -f ~/harvik_space/docker-compose.yml -f ~/harvik_space/docker-compose.prod.yml \
  --env-file ~/harvik_space/.env exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  | gzip > ~/harvik_backups/pg_$(date -u +%Y%m%dT%H%M%SZ).sql.gz

# 2. Private file storage archive
docker run --rm \
  -v harvik_space_backend_storage:/storage:ro \
  -v ~/harvik_backups:/backup \
  alpine tar -czf /backup/files_$(date -u +%Y%m%dT%H%M%SZ).tar.gz -C /storage .

# 3. 14-day local retention to protect free VM disk quota
find ~/harvik_backups -type f -mtime +14 -delete
```

---

## 3. Off-VM Backup Download to Your Workstation (`₹0`)

```powershell
# PowerShell on administrator computer
mkdir C:\harvik_backups -Force
scp -i C:\path\to\oci_private_key ubuntu@<ORACLE_VM_PUBLIC_IP>:~/harvik_backups/pg_*.sql.gz C:\harvik_backups\
scp -i C:\path\to\oci_private_key ubuntu@<ORACLE_VM_PUBLIC_IP>:~/harvik_backups/files_*.tar.gz C:\harvik_backups\
```

---

## 4. Non-Destructive Restore Drill (Separate Database)

```bash
# 1. Create isolated verification database
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env exec -T postgres \
  psql -U "$POSTGRES_USER" -d postgres -c "CREATE DATABASE harvik_restore_verify;"

# 2. Import backup dump into isolated DB
gunzip -c ~/harvik_backups/pg_<timestamp>.sql.gz | \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env exec -T postgres \
  psql -U "$POSTGRES_USER" -d harvik_restore_verify

# 3. Check row counts, then drop verification DB
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env exec -T postgres \
  psql -U "$POSTGRES_USER" -d harvik_restore_verify -c "SELECT count(*) FROM users;"
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env exec -T postgres \
  psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE harvik_restore_verify;"
```

### Observed Evidence
- **PASS (Local):** `scripts/backup_db.py backup` produced a `33,145`-byte dump and isolated `pg_dump` restore matched `105|33|702` row counts.
- **BLOCKED (Cloud):** Live OCI cron + workstation `scp` pull remain blocked until VM provisioning.
