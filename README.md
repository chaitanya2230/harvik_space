# harvik_space

**harvik_space** is a workplace communication platform being developed for Harvik Technologies.

## Project Status

| Phase | Name | Status |
|-------|------|--------|
| Phase 1 | Project Foundation & Infrastructure | Complete |
| Phase 2 | UI/UX, Authentication & User Management | Complete (with limitations) |
| Phase 3+ | LiveKit Video Conferencing, Team Chat, etc. | Not started |

## Technology Stack

| Layer | Technology | Status |
|-------|-----------|--------|
| Frontend | React 18, TypeScript, Vite | Implemented (build broken) |
| Styling | Tailwind CSS | Implemented |
| State Management | Redux Toolkit | Implemented (not wired to app) |
| Backend | Python, FastAPI | Implemented |
| ORM | SQLAlchemy 2.0 | Implemented |
| Migrations | Alembic | Framework ready |
| Database | PostgreSQL 15 | Configured (Docker) |
| Cache | Redis 7 | Configured (Docker) |
| Authentication | JWT (HS256), Argon2id | Implemented |
| Authorization | Role-based (ADMIN/EMPLOYEE) | Implemented |
| Containerization | Docker, Docker Compose | Configured |
| CI/CD | GitHub Actions | Configured |

## Implemented Features

### Authentication
- User login with email/password (`POST /token`)
- JWT access tokens with 15-minute expiration
- Secure password hashing (Argon2id)
- Logout endpoint (`POST /logout`)
- Role-based access control (ADMIN/EMPLOYEE)
- Protected API endpoints

### User Management
- Admin can list users (`GET /api/users`)
- Admin can create employee accounts (`POST /api/users`)
- Admin can activate/deactivate accounts (`PATCH /api/users/{id}/active`)
- Admin can assign roles (`PUT /api/users/{id}/role`)
- Employees can view own profile (`GET /api/user/profile`)
- Employees can update own profile (`PUT /api/user/profile`)
- Employees can change password (`PUT /api/user/change-password`)

### Frontend Pages
- **Login**: Email/password authentication
- **Dashboard**: Welcome message, quick actions (placeholders)
- **Profile**: View and update own profile
- **User Management**: Admin user CRUD (admin only)
- **Settings**: Profile and password settings

### Infrastructure
- Docker Compose with 4 services (frontend, backend, PostgreSQL, Redis)
- Bridge network (`harvik_space_net`)
- Persistent volumes (`postgres_data`, `redis_data`)
- Health checks for all services
- Environment-based credentials
- CORS configured via environment variables

## API Endpoints

| Method | Endpoint | Auth | Role |
|--------|----------|------|------|
| GET | `/` | No | Public |
| GET | `/health/` | No | Public |
| GET | `/health/db` | No | Public |
| GET | `/health/redis` | No | Public |
| GET | `/api/v1/test` | No | Public |
| POST | `/token` | No | Public |
| POST | `/logout` | No | Public |
| GET | `/api/user/profile` | Yes | Any |
| PUT | `/api/user/profile` | Yes | Any |
| PUT | `/api/user/change-password` | Yes | Any |
| GET | `/api/users` | Yes | ADMIN |
| POST | `/api/users` | Yes | ADMIN |
| GET | `/api/users/{id}` | Yes | Owner/ADMIN |
| PATCH | `/api/users/{id}/active` | Yes | ADMIN |
| PUT | `/api/users/{id}/role` | Yes | ADMIN |

## Prerequisites

- Docker Desktop
- Docker Compose v2
- Python 3.12+ (for backend development)
- Node.js 20+ (for frontend development)
- Git

## Quick Start

### 1. Clone and Configure

```bash
cd harvik_space
cp .env.example .env
# Edit .env with secure values (especially SECRET_KEY)
```

### 2. Start Infrastructure

```bash
docker compose up -d postgres redis
```

### 3. Run Database Migrations

```bash
cd backend
alembic upgrade head
```

### 4. Start Backend

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 5. Start Frontend

```bash
cd frontend
npm install
npm install @reduxjs/toolkit react-bootstrap react-icons react-redux  # Missing deps
npm run dev
```

**Note**: The frontend currently has build-blocking issues. See `docs/FRONTEND_DOCUMENTATION.md` for details.

## Access the Application

- Backend API: http://localhost:8000
- API Documentation: http://localhost:8000/docs
- Health Check: http://localhost:8000/health/
- Frontend: http://localhost:5173 (Vite dev server)

## Documentation

Full documentation is in the `docs/` directory:

| Document | Description |
|----------|-------------|
| `docs/INDEX.md` | Documentation entry point |
| `docs/PROJECT_OVERVIEW.md` | Project overview and scope |
| `docs/TECH_STACK.md` | Technology stack details |
| `docs/SYSTEM_ARCHITECTURE.md` | System architecture with diagrams |
| `docs/FOLDER_STRUCTURE.md` | Complete file tree |
| `docs/DATABASE_DESIGN.md` | Database schema and migrations |
| `docs/API_REFERENCE.md` | All API endpoints |
| `docs/AUTHENTICATION_AND_SECURITY.md` | Auth and security analysis |
| `docs/FRONTEND_DOCUMENTATION.md` | Frontend implementation |
| `docs/BACKEND_DOCUMENTATION.md` | Backend implementation |
| `docs/INSTALLATION_AND_SETUP.md` | Setup guide |
| `docs/TESTING_AND_VERIFICATION.md` | Test results |
| `docs/DEPLOYMENT_GUIDE.md` | Deployment considerations |
| `docs/PROJECT_STATUS.md` | Current status matrix |
| `docs/PROJECT_ROADMAP.md` | Future phases (3-7) |

## Testing

### Backend Tests

```bash
cd backend
pip install -r requirements.txt
python -m pytest tests/ -v
```

**Results**: 25/25 tests passed

### Frontend Tests

**Blocked**: Node.js not available, missing dependencies

### Docker Tests

**Blocked**: Docker Desktop not available

## Security Notes

- Passwords are hashed with Argon2id (never plaintext)
- JWT tokens expire after 15 minutes
- `.env` is gitignored; `.env.example` contains placeholders only
- CORS restricted to localhost origins
- **Security limitations**: Token stored in localStorage (XSS risk), no server-side token revocation, no rate limiting on login, weak default SECRET_KEY

## Limitations

- Frontend build is broken (missing dependencies and files)
- Docker Desktop required for full integration testing
- No delete user route implemented
- No rate limiting on authentication endpoints
- No production deployment configured

## Future Phases

- Phase 3: LiveKit video conferencing
- Phase 4: Team chat
- Phase 5: Meeting management, file sharing, notifications
- Phase 6: Administration, security, monitoring
- Phase 7: Testing, optimization, production deployment

## License

Internal project for Harvik Technologies.