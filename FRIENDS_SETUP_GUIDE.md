# harvik_space – Friend's Laptop Setup Guide

This guide helps you independently install, configure, and run the harvik_space workplace communication platform on your own laptop. All instructions are beginner-friendly and executable.

**Important**: Do not copy installed packages, local environment folders, or secrets from another computer. Install everything fresh on your own machine.

---

## 1. Required Software

Install the following on your laptop before proceeding:

| Software | Version | Purpose | Mandatory |
|----------|---------|---------|-----------|
| Docker Desktop | Latest | Runs PostgreSQL, Redis, and backend in containers | Yes |
| Docker Compose | v2 (included with Docker Desktop) | Multi-service orchestration | Yes |
| Python | 3.12+ | Backend development and testing | Yes |
| Node.js | 20+ | Frontend development | Yes |
| Git | Latest | Version control | Yes |

### Verify Installation

Open a terminal and run:

```bash
docker --version
docker compose version
python --version
node --version
npm --version
git --version
```

If any command fails, install the missing software from its official website.

---

## 2. Clone the Repository

```bash
git clone <repository-url>
cd harvik_space
```

Replace `<repository-url>` with the actual GitHub repository URL.

---

## 3. Environment Configuration

Create the environment file from the example:

```bash
cp .env.example .env
```

Open `.env` in a text editor and review the values. The file contains:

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

**Important security notes**:
- The `.env` file is gitignored and must never be committed
- Generate a secure random key for `SECRET_KEY` before any production use
- Do not share your `.env` file with others

---

## 4. Backend Dependencies

### Install Python Packages

Open a terminal in the `backend/` directory:

```bash
cd backend
pip install -r requirements.txt
```

This installs all required Python packages including:
- `fastapi==0.110.0` – Web framework
- `uvicorn[standard]==0.27.0` – ASGI server
- `sqlalchemy==2.0.29` – ORM
- `alembic==1.13.0` – Database migrations
- `psycopg2-binary==2.9.9` – PostgreSQL driver
- `pydantic==2.7.4`, `pydantic-settings==2.2.1` – Configuration and validation
- `argon2-cffi==23.1.0` – Password hashing
- `python-jose[cryptography]==3.3.0` – JWT tokens
- `python-multipart==0.0.9` – Form parsing
- `email-validator==2.2.0` – Email validation
- `pytest==7.4.3`, `pytest-asyncio==0.23.5`, `httpx==0.27.0` – Testing
- `structlog==24.1.0` – Structured logging

### Verify Backend Import

```bash
python -c "from app.main import app; print('Import OK')"
```

Expected output: `Import OK`

---

## 5. Frontend Dependencies

### Install Node.js Packages

Open a terminal in the `frontend/` directory:

```bash
cd frontend
npm install
```

This installs all required Node.js packages including:
- `react`, `react-dom` – UI library
- `react-router-dom` – Client-side routing
- `react-redux`, `@reduxjs/toolkit` – State management
- `axios` – HTTP client
- `tailwindcss`, `postcss`, `autoprefixer` – CSS styling
- `react-bootstrap`, `react-icons` – UI components

### Verify Frontend Build

```bash
npm run build
```

Expected output: Build completes successfully (no errors).

### Verify TypeScript Types

```bash
npx tsc --noEmit
```

Expected output: No errors (command completes silently on success).

---

## 6. Database and Service Setup

### Start PostgreSQL and Redis

From the project root directory:

```bash
docker compose up -d postgres redis
```

Verify the services are healthy:

```bash
docker compose ps
```

Expected output (both should show "healthy"):
```
NAME                        IMAGE                  STATUS
harvik_space-postgres-1     postgres:15-alpine     Up X minutes (healthy)
harvik_space-redis-1        redis:7-alpine         Up X minutes (healthy)
```

### Run Database Migrations

From the `backend/` directory:

```bash
alembic upgrade head
```

This creates all database tables:
- `users`, `roles` (Phase 1 & 2)
- `meetings`, `meeting_participants` (Phase 3)
- `conversations`, `conversation_participants`, `messages` (Phase 4)

Verify tables were created:

```bash
docker compose exec postgres psql -U harvik_user -d harvik_space -c "\dt"
```

---

## 7. Start All Services

### Option A: Docker Compose (Recommended)

From the project root:

```bash
docker compose up -d
```

This starts all four services: frontend, backend, PostgreSQL, Redis.

Verify all services are running:

```bash
docker compose ps
```

All services should show "Up" status.

### Option B: Manual (Without Docker)

If you prefer to run services manually:

**Backend**:
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend**:
```bash
cd frontend
npm install
npm run dev
```

---

## 8. Verify Everything Is Working

### Backend Health Check

```bash
# From the project root, if backend is running in Docker:
docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health/').read().decode())"

# Or if running locally:
python -c "import urllib.request; print(urllib.request.urlopen('http://localhost:8000/health/').read().decode())"
```

Expected response: `{"status":"ok","service":"harvik_space"}`

### API Documentation

Open in your browser: `http://localhost:8000/docs`

### Frontend

If using Docker: `http://localhost:3000`  
If running locally: `http://localhost:5173`

### Run Backend Tests

```bash
cd backend
python -m pytest tests/ -v
```

Expected: All 57 tests pass (25 Phase 1/2 + 14 Phase 3 + 18 Phase 4).

---

## 9. Create a Test Account

### Step 1: Create an Admin Account

The first admin user must be created directly in the database (there is no self-registration for admin accounts).

Run this Python script from the `backend/` directory:

```python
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

**Note**: You need to create the `setup_init_admin.py` file in the `backend/` directory with the code above.

### Step 2: Create a Test Employee Account

Log in as admin at `http://localhost:3000` (Docker) or `http://localhost:5173` (local), navigate to User Management, and create a test employee account.

Or use the API directly:
```bash
# Replace ADMIN_TOKEN with your admin JWT token
curl -X POST http://localhost:8000/api/users \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test User","email":"test@harvik.space","password":"TestPass123!","role":"EMPLOYEE"}'
```

---

## 10. Common Errors and Solutions

| Problem | Cause | Solution |
|---------|-------|----------|
| Docker daemon not running | Docker Desktop not started | Start Docker Desktop from your applications menu |
| Port conflict (5432, 6379, 8000, 3000) | Another service using the port | Stop conflicting services or change ports in `docker-compose.yml` |
| `pip install` fails | Missing build tools | Install Visual C++ Build Tools (Windows) or build-essential (Linux) |
| `npm install` fails | Node.js not installed or outdated | Install Node.js 20+ from https://nodejs.org/ |
| `alembic upgrade head` fails | PostgreSQL not running | Start PostgreSQL: `docker compose up -d postgres` |
| Backend import error | Running from wrong directory | Run from `backend/` directory: `cd backend` |
| Frontend build fails | Missing dependencies | Run `npm install` in `frontend/` directory |
| TypeScript errors | Invalid config | Already fixed in current codebase; ensure you have the latest version |
| Frontend Docker container restarts | nginx healthcheck issue | Fixed in current codebase; healthcheck removed from frontend Dockerfile |

### Backend-Specific Errors

**Module not found errors**:
```
Solution: pip install -r requirements.txt
```

**Database connection refused**:
```
Solution: Ensure PostgreSQL is running: docker compose ps
```

### Frontend-Specific Errors

**npm install fails**:
```
Solution: npm cache clean --force && npm install
```

**Build fails with missing dependencies**:
```
Solution: All required dependencies are now in package.json; run npm install
```

**TypeScript errors**:
```
Solution: The tsconfig.json invalid option has been fixed; pull the latest code
```

---

## 11. Directory Structure After Setup

```
harvik_space/
├── .env                          # Created from .env.example (gitignored)
├── .env.example                  # Template environment variables
├── docker-compose.yml            # Docker Compose configuration
├── FRIENDS_SETUP_GUIDE.md        # This file
├── AGENTS.md                     # Project instructions
├── README.md                     # Project overview
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   ├── versions/
│   │   │   ├── 0001_initial.py          # Users, roles tables
│   │   │   └── 0002_phase3_phase4_tables.py  # Meetings, chat tables
│   ├── app/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── auth.py
│   │   ├── schemas.py
│   │   ├── livekit.py
│   │   ├── websocket.py
│   │   ├── routes/
│   │   │   ├── users.py
│   │   │   ├── meetings.py
│   │   │   ├── conversations.py
│   │   │   └── messages.py
│   │   └── services/
│   │       ├── user_service.py
│   │       ├── meeting_service.py
│   │       ├── conversation_service.py
│   │       └── message_service.py
│   └── tests/
│       ├── test_basic.py
│       ├── test_auth.py
│       ├── test_meetings.py
│       └── test_chat.py
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── index.css
│       ├── pages/
│       │   ├── LoginPage.tsx
│       │   ├── DashboardPage.tsx
│       │   ├── ProfilePage.tsx
│       │   ├── UserManagementPage.tsx
│       │   ├── SettingsPage.tsx
│       │   ├── MeetingLobbyPage.tsx
│       │   ├── MeetingRoomPage.tsx
│       │   └── ChatPage.tsx
│       ├── components/
│       │   ├── Sidebar.tsx
│       │   ├── Header.tsx
│       │   ├── VideoGrid.tsx
│       │   ├── ParticipantList.tsx
│       │   ├── ConversationList.tsx
│       │   ├── MessageThread.tsx
│       │   └── MessageInput.tsx
│       └── components/ui/
│           ├── button.tsx
│           ├── input.tsx
│           ├── label.tsx
│           ├── alert.tsx
│           ├── spinner.tsx
│           └── form.tsx
└── docs/
    └── (15 documentation files)
```

---

## 12. Support

For issues not covered here, check:
- `docs/INSTALLATION_AND_SETUP.md` – Original installation guide
- `docs/TESTING_AND_VERIFICATION.md` – Test results and known issues
- `docs/PROJECT_STATUS.md` – Current implementation status
- `docs/PROJECT_ROADMAP.md` – Future development plans

---

*Friend's Setup Guide generated on Sat Dec 19 2026*
*harvik_space: Workplace Communication Platform*