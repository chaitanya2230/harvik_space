# harvik_space – Installation and Setup Guide

This guide provides step-by-step instructions for setting up the harvik_space development environment locally.

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Docker Desktop | Latest | Container runtime for PostgreSQL, Redis, and backend |
| Docker Compose | v2 | Multi-service orchestration |
| Python | 3.12+ | Backend development |
| Node.js | 20+ | Frontend development |
| Git | Latest | Version control |

### Verify Installation

```bash
docker --version
docker compose version
python --version
node --version
npm --version
git --version
```

## Step 1: Clone the Repository

```bash
git clone <repository-url>
cd harvik_space
```

## Step 2: Environment Configuration

Copy the environment example file:

```bash
cp .env.example .env
```

Review and adjust the values in `.env`:

```env
# Frontend (public - safe to commit)
VITE_API_URL=http://localhost:8000/api
VITE_WS_URL=ws://localhost:8000/ws

# Backend (sensitive - never commit)
POSTGRES_DB=harvik_space
POSTGRES_USER=harvik_user
POSTGRES_PASSWORD=change_me_in_production
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=change_me_in_production
APP_NAME=harvik_space
APP_VERSION=0.1.0
DEBUG=true
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Authentication (MUST change in production)
SECRET_KEY=<generate-a-secure-random-key>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
```

**Important**:
- The `.env` file is gitignored and should never be committed
- Generate a secure random key for `SECRET_KEY` before production use
- The default `change-me-secret-key` is insecure

## Step 3: Start Infrastructure Services

Start PostgreSQL and Redis using Docker Compose:

```bash
docker compose up -d postgres redis
```

Verify the services are healthy:

```bash
docker compose ps
```

Expected output:
```
NAME                IMAGE                  STATUS
harvik_space-postgres-1  postgres:15-alpine   healthy
harvik_space-redis-1     redis:7-alpine       healthy
```

## Step 4: Database Migrations

Run Alembic migrations to create the database schema:

```bash
cd backend
alembic upgrade head
```

**Note**: The `alembic/versions/` directory is currently empty. You may need to generate an initial migration first:

```bash
alembic revision --autogenerate -m "initial migration"
alembic upgrade head
```

Verify the tables were created:

```bash
docker compose exec postgres psql -U harvik_user -d harvik_space -c "\dt"
```

## Step 5: Start the Backend

Install Python dependencies:

```bash
cd backend
pip install -r requirements.txt
```

Start the FastAPI server:

```bash
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Verify the backend is running:

```bash
curl http://localhost:8000/health/
```

Expected response:
```json
{"status": "ok", "service": "harvik_space"}
```

View API documentation:

```bash
open http://localhost:8000/docs
```

## Step 6: Start the Frontend

Install Node.js dependencies:

```bash
cd frontend
npm install
```

**Important**: The following dependencies are imported in the source code but not listed in `package.json`. You must install them manually:

```bash
npm install @reduxjs/toolkit react-bootstrap react-icons react-redux
```

Start the development server:

```bash
npm run dev
```

The frontend will be available at `http://localhost:5173` (Vite default port).

**Note**: The frontend currently has build-blocking issues:
- Missing `index.html` (Vite entry point)
- Missing `postcss.config.js` (Tailwind CSS)
- Broken imports from non-existent `components/ui`
- Missing Redux Provider and BrowserRouter in `main.tsx`
- Invalid TypeScript option `useUnknownInCastBox`

These issues must be fixed before the frontend will build and run correctly.

## Step 7: Create Initial Admin Account

There is no automated initial admin creation script. To create the first admin user:

**Option A: Using the backend API (after creating an employee first)**

1. Create an employee account via `POST /api/users` (requires admin – circular dependency)
2. OR directly insert into the database:

```bash
docker compose exec postgres psql -U harvik_user -d harvik_space
```

```sql
INSERT INTO users (full_name, email, hashed_password, role, is_active)
VALUES ('Admin User', 'admin@harvik.space', '<argon2id-hash>', 'ADMIN', true);
```

Generate the argon2id hash using Python:

```python
from argon2 import PasswordHasher
hasher = PasswordHasher()
print(hasher.hash("SecureAdminPass123!"))
```

**Option B: Create a setup script**

Create a Python script that checks if any admin exists and creates one if not:

```python
# backend/setup_init_admin.py
from app.database import SessionLocal, User, engine
from app.database import Base
import os

Base.metadata.create_all(bind=engine)
db = SessionLocal()

admin_email = os.getenv("INIT_ADMIN_EMAIL", "admin@harvik.space")
admin_password = os.getenv("INIT_ADMIN_PASSWORD", "ChangeMe123!")

existing = db.query(User).filter(User.role == "ADMIN").first()
if not existing:
    user = User(full_name="Administrator", email=admin_email, role="ADMIN", is_active=True)
    user.set_password(admin_password)
    db.add(user)
    db.commit()
    print(f"Created admin user: {admin_email}")
else:
    print("Admin user already exists")

db.close()
```

Run it:
```bash
cd backend
INIT_ADMIN_EMAIL=admin@harvik.space INIT_ADMIN_PASSWORD=SecureAdminPass123! python setup_init_admin.py
```

## Step 8: Verify the Complete Setup

1. Open the frontend at `http://localhost:5173`
2. Log in with the admin credentials
3. Navigate to `/user-management` to verify admin access
4. Navigate to `/profile` to verify user profile access
5. Navigate to `/settings` to verify settings page

## Troubleshooting

### Docker Issues

**Problem**: Docker daemon not running
**Solution**: Start Docker Desktop

**Problem**: Container health checks failing
**Solution**: Check logs: `docker compose logs <service-name>`

**Problem**: Port conflicts (5432, 6379, 8000, 3000)
**Solution**: Stop conflicting services or change ports in `docker-compose.yml`

### Backend Issues

**Problem**: Module not found errors
**Solution**: Ensure all dependencies installed: `pip install -r requirements.txt`

**Problem**: Database connection refused
**Solution**: Ensure PostgreSQL is running: `docker compose ps`

**Problem**: Import errors in `app.main`
**Solution**: Ensure you're running from the `backend/` directory

### Frontend Issues

**Problem**: `npm install` fails
**Solution**: Ensure Node.js 20+ is installed, clear npm cache: `npm cache clean --force`

**Problem**: Build fails with missing dependencies
**Solution**: Install missing packages: `npm install @reduxjs/toolkit react-bootstrap react-icons react-redux`

**Problem**: TypeScript errors
**Solution**: Fix `tsconfig.json` (remove invalid `useUnknownInCastBox` option), fix import paths

### Test Issues

**Problem**: Backend tests fail
**Solution**: Run from `backend/` directory: `python -m pytest tests/ -v`

**Problem**: Database tests fail
**Solution**: Ensure PostgreSQL is running and migrations applied

## Directory Structure After Setup

```
harvik_space/
├── .env                          # Created from .env.example (gitignored)
├── docker-compose.yml
├── backend/
│   ├── alembic/versions/         # Migration files (after alembic revision)
│   └── app/
├── frontend/
│   ├── node_modules/             # Installed by npm install
│   └── src/
├── docs/
└── .github/
```

## Support

For issues not covered here, check:
- `docs/TESTING_AND_VERIFICATION.md` – Test results and known issues
- `docs/PROJECT_STATUS.md` – Current implementation status
- `docs/PROJECT_ROADMAP.md` – Future development plans