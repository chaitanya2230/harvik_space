# harvik_space – Deployment Guide

This document covers deployment considerations for harvik_space across development, staging, and production environments.

## Deployment Environments

| Environment | Status | Configuration |
|-------------|--------|---------------|
| Development | Implemented | Docker Compose, local PostgreSQL/Redis |
| Staging | Not configured | No staging environment defined |
| Production | Not configured | No production deployment defined |

## Development Deployment

### Using Docker Compose (Recommended)

**File**: `docker-compose.yml`

**Services**:
- frontend (port 3000)
- backend (port 8000)
- postgres (port 5432)
- redis (port 6379)

**Commands**:
```bash
# Copy environment file
cp .env.example .env

# Edit .env with secure values (especially SECRET_KEY)

# Start all services
docker compose up -d

# View logs
docker compose logs -f

# Stop services
docker compose down

# Stop and remove volumes (deletes database data!)
docker compose down -v
```

**Health Checks**:
- Frontend: Nginx health check via `wget`
- Backend: `curl -f http://127.0.0.1:8000/health/`
- PostgreSQL: `pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}`
- Redis: `redis-cli ping`

**Restart Policy**: All services use `restart: unless-stopped`

### Local Development (Without Docker)

**Backend**:
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend** (BLOCKED - missing dependencies and files):
```bash
cd frontend
npm install
npm run dev
```

**Database**:
- PostgreSQL must be running (Docker or local installation)
- Run `alembic upgrade head` to create tables

## Production Deployment Considerations

### Architecture Proposal

```mermaid
graph TD
    subgraph Internet [Public Internet]
        LB[Load Balancer<br/>HTTPS Termination]
    end

    subgraph VPC [Private VPC]
        subgraph App_Tier [Application Tier]
            FE[Frontend<br/>Vercel or nginx]
            BE[Backend<br/>FastAPI + uvicorn<br/>Multiple replicas]
        end

        subgraph Data_Tier [Data Tier]
            PG[PostgreSQL<br/>Managed or self-hosted<br/>With backups]
            RD[Redis<br/>Cache layer<br/>Restricted access]
        end

        subgraph Media_Tier [Media Tier (Phase 3+)]
            LK[LiveKit Server<br/>WebRTC media<br/>Public UDP/TURN]
        end
    end

    LB --> FE
    LB --> BE
    BE --> PG
    BE --> RD
    BE --> LK
```

### Required Changes for Production

| Area | Current State | Production Requirement |
|------|--------------|----------------------|
| SECRET_KEY | "change-me-secret-key" | Strong random key via secret management |
| Database credentials | Default in .env.example | Secret manager (AWS Secrets Manager, etc.) |
| Redis password | Default in .env.example | Secret manager |
| CORS origins | localhost only | Production domain(s) |
| HTTPS | Not configured | Required (TLS termination) |
| Rate limiting | Not implemented | Required on login endpoint |
| Token storage | localStorage | HttpOnly, Secure cookies recommended |
| Logging | structlog JSON | Centralized logging (ELK, etc.) |
| Monitoring | Not implemented | Health checks, metrics, alerting |
| Backups | Not implemented | PostgreSQL backup strategy |
| Secret management | .env file | AWS Secrets Manager, HashiCorp Vault, etc. |

### Environment Variables for Production

```env
# Required for production
SECRET_KEY=<strong-random-256-bit-key>
POSTGRES_DB=harvik_space_prod
POSTGRES_USER=harvik_app
POSTGRES_PASSWORD=<strong-password>
REDIS_PASSWORD=<strong-password>
CORS_ORIGINS=https://harvik-space.example.com
DEBUG=false
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
```

### Docker Production Considerations

1. **Multi-stage builds**: Frontend Dockerfile already uses multi-stage (builder + nginx)
2. **Non-root user**: Containers should run as non-root user
3. **Resource limits**: Set CPU/memory limits in Docker Compose
4. **Read-only filesystem**: Consider read-only root filesystem with tmpfs for writable paths
5. **Secret management**: Use Docker secrets or external secret manager

### Frontend Deployment (Vercel)

Per AGENTS.md Section 2: "Frontend hosting: Vercel is the preferred initial option"

**Build Command**: `npm run build` (requires `tsc && vite build`)

**Environment Variables**:
- `VITE_API_URL` – Backend API URL
- `VITE_WS_URL` – WebSocket URL (future)

### Backend Deployment

**Options**:
- Cloud VM/container service (per AGENTS.md Section 2)
- Container orchestration (Kubernetes, ECS, etc.)
- PaaS (Heroku, Railway, etc.)

**Requirements**:
- Python 3.12+
- PostgreSQL database
- Redis cache
- Environment variables configured
- Reverse proxy (nginx) for SSL termination

### Database Deployment

**Options**:
- Managed PostgreSQL (AWS RDS, Google Cloud SQL, Azure Database)
- Self-hosted PostgreSQL with backups

**Requirements**:
- Automated backups
- Point-in-time recovery
- Connection pooling
- Read replicas (for scaling)

### Redis Deployment

**Options**:
- Managed Redis (AWS ElastiCache, Redis Cloud)
- Self-hosted Redis with persistence

**Requirements**:
- Restricted network access (only backend can connect)
- Persistence configuration (AOF or RDB)
- High availability (Redis Sentinel or Cluster)

---

## CI/CD Pipeline

**File**: `.github/workflows/ci.yml`

**Triggers**: Push to `main`/`develop`, Pull Request to `main`

**Jobs**:

### Frontend Job
1. Checkout repository
2. Set up Node.js (v20)
3. Install dependencies (`npm ci`)
4. TypeScript check (`npx tsc --noEmit`)
5. ESLint (`npx eslint src/`)
6. Production build (`npm run build`)

### Backend Job
1. Checkout repository
2. Set up Python (v3.12)
3. Install dependencies (`pip install -r requirements.txt`)
4. Backend linting (`ruff check app/` - if available)
5. Backend tests (`python -m pytest tests/ -v`)
6. Import verification (`python -c "from app.main import app; print('Import OK')"`)

### Docker Job
1. Checkout repository
2. Install Docker Compose plugin
3. Validate `docker-compose.yml` (`docker compose config`)

**Current CI Status**: Workflow file exists but has not been triggered in this environment

---

## Monitoring and Logging

### Structured Logging

**Implementation**: `structlog` with JSON renderer (`backend/app/main.py`)

**Log Output**: JSON-formatted logs for easy parsing by log aggregation systems

**Log Levels**:
- INFO: Application startup, health checks
- WARNING: HTTP exceptions, authentication failures
- ERROR: Database/Redis connectivity failures

### Health Checks

| Endpoint | Purpose | Frequency |
|----------|---------|-----------|
| `GET /health/` | Basic service health | Every 30s (Docker) |
| `GET /health/db` | Database connectivity | Every 30s (Docker) |
| `GET /health/redis` | Redis connectivity | Every 30s (Docker) |

### Not Implemented

- Metrics collection (Prometheus, etc.)
- Alerting (PagerDuty, etc.)
- Distributed tracing
- Log aggregation (ELK stack, etc.)
- Uptime monitoring

---

## Security Considerations for Deployment

1. **HTTPS**: Required for all production traffic (TLS termination at load balancer)
2. **WSS**: Required for WebSocket connections (future phases)
3. **Secret management**: Use AWS Secrets Manager, HashiCorp Vault, or similar
4. **Network segmentation**: Database and Redis should not be publicly accessible
5. **Rate limiting**: Implement on login endpoint (not yet implemented)
6. **CORS**: Restrict to production domain(s)
7. **Content Security Policy**: Implement for frontend
8. **Regular security updates**: Keep dependencies updated

---

## Rollback and Recovery

### Database Backup

```bash
# Create backup
docker compose exec postgres pg_dump -U harvik_user harvik_space > backup.sql

# Restore backup
docker compose exec -T postgres psql -U harvik_user harvik_space < backup.sql
```

### Service Rollback

```bash
# Rollback to previous image
docker compose up -d --force-recreate backend

# Rollback database migration
alembic downgrade <revision-id>
```

---

## Known Deployment Limitations

1. **No staging environment**: Only development Docker Compose is configured
2. **No production deployment scripts**: No Terraform, CloudFormation, or similar
3. **No automated backups**: Database backup must be manual
4. **No monitoring**: No metrics, alerting, or log aggregation
5. **Frontend build broken**: Missing dependencies and files prevent production build
6. **No SSL/TLS configuration**: No certificates or HTTPS setup