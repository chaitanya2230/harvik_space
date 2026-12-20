# DEPLOYMENT_AND_ROLLBACK_GUIDE.md

---

## 1. Pre-Deployment Verification Checklist

Run before every release (zero-cost automated gates):
```bash
python scripts/verify_quality.py --with-audit
docker compose --env-file .env.example config --quiet
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.example config --quiet
```

---

## 2. Standard Release Deployment Steps

1. **Take a Pre-Release PostgreSQL Backup:**
   ```bash
   python scripts/backup_db.py backup --output backups/pre_release_$(date +%Y%m%d_%H%M%S).sql
   ```
2. **Pull Approved Release Revision & Rebuild:**
   ```bash
   git pull --ff-only origin <branch>
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
   *(Note: `backend/Dockerfile` automatically runs `alembic upgrade head` before starting `uvicorn`.)*
3. **Verify Service Health:**
   ```bash
   docker compose ps
   curl -fsS https://$HARVIK_DOMAIN/health/
   curl -fsS https://$HARVIK_DOMAIN/health/db
   curl -fsS https://$HARVIK_DOMAIN/health/redis
   ```
4. **Verify Admin Overview:** Log in as an `ADMIN` user, open `/admin`, and confirm `PostgreSQL Database`, `Redis Coordination`, and `LiveKit Media SFU` report `healthy`.

---

## 3. Rollback Procedures

### 3.1 Application Code Rollback (No Schema Downgrade Needed)
```bash
git checkout <previous-known-good-tag-or-commit>
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

### 3.2 Database + Application Rollback (If Migration Introduced an Issue)
1. Stop backend/frontend traffic so writes cease:
   ```bash
   docker compose stop frontend backend
   ```
2. Either downgrade the migration (`docker compose run --rm --no-deps backend alembic downgrade <prev_rev>`) **or** restore the pre-release SQL snapshot:
   ```bash
   python scripts/backup_db.py restore --input backups/pre_release_<timestamp>.sql --confirm
   ```
3. Check out the previous commit and bring services back up:
   ```bash
   git checkout <previous-commit>
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
