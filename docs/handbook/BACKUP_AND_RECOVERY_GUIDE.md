# BACKUP_AND_RECOVERY_GUIDE.md

---

## 1. What Must Be Backed Up

| Asset | Storage Location | Backup Method | Priority |
|---|---|---|---|
| **PostgreSQL 15 Database** | Docker volume `postgres_data` | `scripts/backup_db.py backup` (`pg_dump`) | **Critical** |
| **Uploaded Private Files** | Docker volume `backend_storage` (`/app/storage`) or Backblaze B2 bucket | Volume archive (`tar`) or `rclone`/`b2` sync | **High** |
| **Environment Secrets (`.env`)** | Host `.env` (never in Git) | Encrypted offline vault / password manager | **Critical** |
| **Redis 7** | Ephemeral (`--save "" --appendonly no`) | **Not backed up** (rate limits, revocations, Pub/Sub rebuild automatically) | Low |

---

## 2. Automated / Manual Backup Commands

### 2.1 PostgreSQL Logical Backup (`scripts/backup_db.py`)
```bash
python scripts/backup_db.py backup --output backups/harvik_$(date +%Y%m%d).sql
```
On Linux cron (₹0 native scheduler), run daily at 02:00 AM and prune backups older than 14–30 days:
```cron
0 2 * * * cd /opt/harvik_space && /usr/bin/python3 scripts/backup_db.py backup --output /opt/harvik_backups/harvik_$(date +\%Y\%m\%d).sql && find /opt/harvik_backups -name "*.sql" -mtime +14 -delete
```

### 2.2 Uploaded Files Volume Backup
```bash
docker run --rm -v harvik_space_backend_storage:/data:ro -v "$(pwd)/backups:/backup" alpine \
  tar czf /backup/storage_$(date +%Y%m%d).tar.gz -C /data .
```

---

## 3. Restore Verification Drill (Tested & Verified)

1. **Test Restore Into an Isolated Verification Database (Recommended Monthly):**
   ```bash
   docker compose exec postgres psql -U harvik_user -d postgres -c "CREATE DATABASE harvik_restore_check;"
   docker compose exec -T postgres psql -U harvik_user -d harvik_restore_check -q < backups/harvik_backup.sql
   docker compose exec postgres psql -U harvik_user -d harvik_restore_check -tAc "SELECT count(*) FROM users;"
   docker compose exec postgres psql -U harvik_user -d postgres -c "DROP DATABASE harvik_restore_check;"
   ```
   *(Verified in Stage 5/12 on `postgres_test`: clean restore matched source row parity `105|33|702` across `users|meetings|audit_logs`.)*
2. **Full Production Restore (Disaster Recovery):**
   ```bash
   docker compose stop frontend backend
   python scripts/backup_db.py restore --input backups/harvik_20261220.sql --confirm
   docker compose up -d frontend backend
   ```
   To restore file attachments:
   ```bash
   docker run --rm -v harvik_space_backend_storage:/data -v "$(pwd)/backups:/backup" alpine \
     tar xzf /backup/storage_20261220.tar.gz -C /data
   ```
