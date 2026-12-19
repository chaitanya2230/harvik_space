# harvik_space – System Architecture

This document describes the system architecture of harvik_space based on the actual current implementation.

## High-Level Architecture

The application follows a client-server architecture with a Docker-based infrastructure.

```mermaid
graph TD
    subgraph Client_Browser [Client Browser]
        UI[React Frontend<br/>TypeScript + Tailwind CSS<br/>Redux Toolkit<br/>Port 3000]
    end

    subgraph Docker_Network [Docker Bridge Network: harvik_space_net]
        subgraph Backend_Service [Backend Container]
            API[FastAPI Application<br/>Port 8000]
            Auth[Authentication Module<br/>JWT + Argon2id]
            Users[User Management Routes]
            DB_Config[SQLAlchemy + Alembic]
            Config[Pydantic Settings]
        end

        subgraph Database_Service [PostgreSQL Container]
            DB[(PostgreSQL 15<br/>Port 5432<br/>Volume: postgres_data)]
        end

        subgraph Cache_Service [Redis Container]
            Redis[(Redis 7<br/>Port 6379<br/>Volume: redis_data)]
        end
    end

    UI -->|HTTP + Bearer Token| API
    API -->|SQLAlchemy| DB
    API -->|Health Check| Redis
    DB -.->|Persistent Volume| DB
    Redis -.->|Persistent Volume| Redis
```

## Architecture Layers

### Layer 1: Client (Frontend)

**Technology**: React 18 + TypeScript + Vite + Tailwind CSS + Redux Toolkit

**Responsibilities**:
- Render UI components (Login, Dashboard, Profile, User Management, Settings)
- Manage authentication state (token, user info, authentication status)
- Make API calls to FastAPI backend via Axios with Bearer token
- Handle routing (login, dashboard, profile, user management, settings)
- Display loading, error, and empty states

**Files**:
- `frontend/src/App.tsx` – Main application component with routing
- `frontend/src/LoginPage.tsx` – Login page
- `frontend/src/DashboardPage.tsx` – Dashboard page
- `frontend/src/ProfilePage.tsx` – Profile page
- `frontend/src/UserManagementPage.tsx` – User management page
- `frontend/src/SettingsPage.tsx` – Settings page
- `frontend/src/redux/authSlice.ts` – Authentication state management
- `frontend/src/redux/store.ts` – Redux store configuration

**Current Issues**:
- Missing Redux Provider wrapping in `main.tsx`
- Missing `BrowserRouter` in `main.tsx`
- Imports from non-existent `components/ui`, `components/Sidebar`, `components/Header`
- Missing `index.html` for Vite
- Missing `postcss.config.js` for Tailwind CSS
- Missing dependencies: `@reduxjs/toolkit`, `react-bootstrap`, `react-icons`, `react-redux`

### Layer 2: Application Server (Backend)

**Technology**: Python 3.12 + FastAPI + SQLAlchemy + Alembic + Pydantic + argon2-cffi + python-jose

**Responsibilities**:
- Expose REST API endpoints
- Authenticate users (JWT tokens)
- Authorize access based on roles (ADMIN/EMPLOYEE)
- Manage users and roles in database
- Validate all incoming data via Pydantic schemas
- Structured logging via structlog
- Error handling with safe responses (no stack traces exposed)

**Files**:
- `backend/app/main.py` – FastAPI app creation, CORS middleware, route inclusion
- `backend/app/auth.py` – Authentication utilities, login/logout routes, profile routes
- `backend/app/database.py` – SQLAlchemy models (User, Role), engine, session
- `backend/app/config.py` – Pydantic settings from environment variables
- `backend/app/schemas.py` – Pydantic request/response schemas
- `backend/app/services/user_service.py` – User business logic
- `backend/app/routes/users.py` – User management routes

**API Endpoints**:
| Method | Endpoint | Auth | Role |
|--------|----------|------|------|
| GET | `/` | No | Public |
| GET | `/health/` | No | Public |
| GET | `/health/db` | No | Public |
| GET | `/health/redis` | No | Public |
| GET | `/api/v1/test` | No | Public |
| POST | `/token` | No | Public |
| POST | `/logout` | No | Public |
| GET | `/api/user/profile` | Yes | Any authenticated |
| PUT | `/api/user/profile` | Yes | Any authenticated |
| PUT | `/api/user/change-password` | Yes | Any authenticated |
| GET | `/api/users` | Yes | ADMIN only |
| POST | `/api/users` | Yes | ADMIN only |
| GET | `/api/users/{user_id}` | Yes | Owner or ADMIN |
| PATCH | `/api/users/{user_id}/active` | Yes | ADMIN only |
| PUT | `/api/users/{user_id}/role` | Yes | ADMIN only |

### Layer 3: Data Storage (PostgreSQL)

**Technology**: PostgreSQL 15 (Docker image `postgres:15-alpine`)

**Responsibilities**:
- Durable storage of user accounts and roles
- Persistent data via Docker volume `postgres_data`
- Health check via `pg_isready`

**Tables**:
- `users` – id, full_name, email, hashed_password, role, is_active, created_at, updated_at
- `roles` – id, name, description

**Files**:
- `backend/alembic/` – Alembic migration framework
- `backend/alembic/env.py` – Migration environment configuration
- `backend/alembic/script.py.mako` – Migration template

**Note**: No migration version files exist in `alembic/versions/`. The migration template exists but no `alembic revision` has been generated to create actual migration files.

### Layer 4: Cache / Coordination (Redis)

**Technology**: Redis 7 (Docker image `redis:7-alpine`)

**Responsibilities**:
- Cache / coordination (currently configured but not actively used by application code)
- Health check via `redis-cli ping`
- Persistence: Disabled (`--save "" --append-only no`)

**Files**:
- `docker-compose.yml` – Redis service definition

## Data Flow

### Authentication Flow

```
1. User enters email/password on LoginPage
2. Frontend sends POST /token with form data
3. Backend validates credentials against PostgreSQL
4. Backend creates JWT token (HS256, 15-min expiry)
5. Frontend stores token in localStorage
6. Frontend redirects to /dashboard
7. Subsequent API requests include Authorization: Bearer <token>
8. Backend verifies JWT on each request
9. Backend checks user role for admin endpoints
```

### User Management Flow (Admin)

```
1. Admin navigates to /user-management
2. Frontend sends GET /api/users with Bearer token
3. Backend verifies token, checks admin role
4. Backend queries PostgreSQL for all users
5. Frontend displays user list with edit/delete actions
6. Admin clicks "Edit" on a user
7. Frontend sends PUT /api/users/{user_id}/role with new role
8. Backend verifies admin role, updates PostgreSQL
```

### Data Flow Diagram

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant F as Frontend (React)
    participant B as Backend (FastAPI)
    participant DB as PostgreSQL
    participant R as Redis

    U->>F: Enter credentials
    F->>B: POST /token (form data)
    B->>DB: Verify credentials
    DB-->>B: User record
    B->>B: Generate JWT token
    B-->>F: {access_token, token_type}
    F->>F: Store in localStorage
    F->>F: Redirect to /dashboard

    F->>B: GET /api/user/profile (Bearer token)
    B->>B: Verify JWT signature & expiry
    B->>DB: Query user by ID
    DB-->>B: User data
    B-->>F: User profile JSON
    F->>F: Display profile
```

## Docker Infrastructure Architecture

```mermaid
graph TD
    subgraph Host [Host Machine]
        subgraph Docker [Docker Engine]
            subgraph Network [harvik_space_net Bridge]
                FE[frontend<br/>node:20-alpine + nginx<br/>Port 3000:80]
                BE[backend<br/>python:3.12-slim<br/>Port 8000:8000]
                PG[postgres<br/>postgres:15-alpine<br/>Port 5432:5432]
                RD[redis<br/>redis:7-alpine<br/>Port 6379:6379]
            end

            PG_Vol[postgres_data Volume]
            RD_Vol[redis_data Volume]
        end
    end

    FE -->|Depends on healthy| BE
    BE -->|Depends on healthy| PG
    BE -->|Depends on healthy| RD
    PG <-->|Persistent data| PG_Vol
    RD <-->|Persistent data| RD_Vol
```

### Service Configuration

| Service | Image | Ports | Volumes | Health Check | Restart Policy |
|---------|-------|-------|---------|-------------|----------------|
| frontend | Built from Dockerfile | 3000:80 | `./frontend/src:/app/src:ro`, `/app/node_modules` | Implicit via nginx | unless-stopped |
| backend | Built from Dockerfile | 8000:8000 | None | `curl -f http://127.0.0.1:8000/health/` | unless-stopped |
| postgres | postgres:15-alpine | 5432:5432 | `postgres_data:/var/lib/postgresql/data` | `pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}` | unless-stopped |
| redis | redis:7-alpine | 6379:6379 | `redis_data:/data` | `redis-cli ping` | unless-stopped |

## CI/CD Architecture

```mermaid
graph LR
    subgraph GitHub [GitHub Repository]
        Push[Push to main/develop]
        PR[Pull Request to main]
    end

    subgraph CI [GitHub Actions]
        FE_Job[Frontend Job<br/>Node.js 20<br/>npm ci, tsc, eslint, build]
        BE_Job[Backend Job<br/>Python 3.12<br/>pip install, pytest, import check]
        Docker_Job[Docker Job<br/>docker compose config]
    end

    Push --> FE_Job
    Push --> BE_Job
    Push --> Docker_Job
    PR --> FE_Job
    PR --> BE_Job
    PR --> Docker_Job
```

**Workflow File**: `.github/workflows/ci.yml`

**Jobs**:
1. **frontend** – `npm ci`, `npx tsc --noEmit`, `npx eslint src/`, `npm run build`
2. **backend** – `pip install -r requirements.txt`, `python -m pytest tests/ -v`, `python -c "from app.main import app; print('Import OK')"`
3. **docker** – `docker compose version`, `docker compose config`, `docker compose config --quiet`

## Known Architectural Limitations

1. **Frontend build is broken**: Missing dependencies (`@reduxjs/toolkit`, `react-bootstrap`, `react-icons`, `react-redux`), missing `index.html`, missing `postcss.config.js`, broken imports from non-existent `components/ui`
2. **Frontend routing incomplete**: No `<Routes>`/`<Route>` in App.tsx, `ProtectedRoute` defined but unused, `Alert` incorrectly imported from react-router-dom
3. **No Redux Provider**: `main.tsx` doesn't wrap app with Provider or BrowserRouter
4. **No actual database tables created**: Alembic `versions/` directory is empty; no migration version files exist
5. **Redis not actively used**: Configured but no application code uses Redis for caching or coordination
6. **Token storage in localStorage**: XSS vulnerability; no HttpOnly cookie approach
7. **No server-side token revocation**: JWT is stateless; logout only removes client-side token