# harvik_space – Backend Documentation

This document covers the FastAPI backend implementation for harvik_space Phase 1 & 2.

## Backend Architecture

```mermaid
graph TD
    subgraph FastAPI_App [FastAPI Application]
        Main[main.py<br/>App creation, CORS, routes]
        Auth[auth.py<br/>JWT, login/logout, profiles]
        Users[routes/users.py<br/>User CRUD routes]
        Service[services/user_service.py<br/>Business logic]
        Config[config.py<br/>Pydantic settings]
        DB[database.py<br/>SQLAlchemy models, engine]
        Schemas[schemas.py<br/>Pydantic validation]
    end

    Main --> Auth
    Main --> Users
    Auth --> Config
    Auth --> DB
    Auth --> Schemas
    Users --> Service
    Service --> DB
    Service --> Schemas
    DB -->|PostgreSQL| Postgres[(PostgreSQL 15)]
    Main -->|Health Check| Redis[(Redis 7)]
```

## Backend Modules

### 1. `backend/app/main.py`

**Purpose**: Main FastAPI application entry point

**Responsibilities**:
- Create FastAPI app instance
- Configure CORS middleware with environment-based origins
- Include authentication routes
- Include user management routes
- Define health check endpoints (`/health/`, `/health/db`, `/health/redis`)
- Define root endpoint (`/`)
- Define test endpoint (`/api/v1/test`)
- Configure structured logging (structlog with JSON renderer)
- Configure global exception handler for HTTPException

**Key Code**:
```python
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)

include_auth_routes(app)
app.include_router(users_router)
```

**Routes Registered**:
- `GET /` – Root info
- `GET /health/` – Basic health
- `GET /health/db` – Database health
- `GET /health/redis` – Redis health
- `GET /api/v1/test` – Test endpoint
- `POST /token` – Login (from auth.py)
- `POST /logout` – Logout (from auth.py)
- `GET /api/user/profile` – Get profile (from auth.py)
- `PUT /api/user/profile` – Update profile (from auth.py)
- `PUT /api/user/change-password` – Change password (from auth.py)
- `GET /api/users` – List users (from routes/users.py)
- `POST /api/users` – Create user (from routes/users.py)
- `GET /api/users/{user_id}` – Get user (from routes/users.py)
- `PATCH /api/users/{user_id}/active` – Toggle active (from routes/users.py)
- `PUT /api/users/{user_id}/role` – Update role (from routes/users.py)

### 2. `backend/app/auth.py`

**Purpose**: Authentication utilities and routes

**Responsibilities**:
- JWT token creation and verification
- Password verification with Argon2id
- User credential authentication
- Login endpoint (`POST /token`)
- Logout endpoint (`POST /logout`)
- Profile endpoints (`GET/PUT /api/user/profile`)
- Password change endpoint (`PUT /api/user/change-password`)
- Authentication dependencies (`get_current_user`, `get_current_active_user`, `get_current_admin_user`)

**Key Functions**:
- `create_access_token(data, expires_delta)` – Creates JWT token
- `verify_token(token)` – Verifies and decodes JWT
- `authenticate_user_password(password, hashed_password)` – Verifies password
- `get_db()` – Database session dependency
- `authenticate_user_credentials(db, email, password)` – Full credential check
- `get_current_user(token, db)` – Get authenticated user from JWT
- `get_current_active_user(current_user)` – Check user is active
- `get_current_admin_user(current_user)` – Check user is admin
- `include_auth_routes(app)` – Register all auth routes

### 3. `backend/app/config.py`

**Purpose**: Pydantic settings configuration

**Responsibilities**:
- Load configuration from environment variables
- Provide defaults for all settings
- Validate configuration values

**Settings**:
| Setting | Env Var | Default | Description |
|---------|---------|---------|-------------|
| app_name | HARVIK_APP_NAME | "harvik_space" | Application name |
| app_version | HARVIK_APP_VERSION | "0.1.0" | Application version |
| debug | HARVIK_DEBUG | True | Debug mode |
| log_level | HARVIK_LOG_LEVEL | "INFO" | Log level |
| secret_key | HARVIK_SECRET_KEY | "change-me-secret-key" | JWT signing key |
| algorithm | HARVIK_ALGORITHM | "HS256" | JWT algorithm |
| access_token_expire_minutes | HARVIK_ACCESS_TOKEN_EXPIRE_MINUTES | 15 | Token expiry in minutes |
| postgres_db | HARVIK_POSTGRES_DB | "harvik_space" | Database name |
| postgres_user | HARVIK_POSTGRES_USER | "harvik_user" | Database user |
| postgres_password | HARVIK_POSTGRES_PASSWORD | "change_me" | Database password |
| postgres_host | HARVIK_POSTGRES_HOST | "postgres" | Database host |
| postgres_port | HARVIK_POSTGRES_PORT | 5432 | Database port |
| postgres_dsn | HARVIK_POSTGRES_DSN | Full DSN | Database connection URL |
| redis_host | HARVIK_REDIS_HOST | "redis" | Redis host |
| redis_port | HARVIK_REDIS_PORT | 6379 | Redis port |
| redis_password | HARVIK_REDIS_PASSWORD | "change_me" | Redis password |
| cors_origins | HARVIK_CORS_ORIGINS | ["http://localhost:3000", "http://127.0.0.1:3000"] | CORS origins |
| host | HARVIK_APP_HOST | "0.0.0.0" | Server host |
| port | HARVIK_APP_PORT | 8000 | Server port |

**Config Class**: `Settings(BaseSettings)` with `SettingsConfigDict(env_prefix="HARVIK_", env_file=".env")`

### 4. `backend/app/database.py`

**Purpose**: SQLAlchemy database configuration and models

**Responsibilities**:
- Create SQLAlchemy engine and session factory
- Define `User` and `Role` models
- Provide `get_db()` dependency for FastAPI

**Models**:

**User**:
- id (Integer, PK)
- full_name (String(100), required)
- email (String(254), unique, required, indexed)
- hashed_password (String(255), required)
- role (String(20), default "EMPLOYEE")
- is_active (Boolean, default True)
- created_at (DateTime, server default)
- updated_at (DateTime, server default, on update)
- Methods: `verify_password()`, `set_password()`

**Role**:
- id (Integer, PK)
- name (String(20), unique, required, indexed)
- description (String(100), nullable)
- created_at, updated_at
- Static methods: `admin()`, `employee()`

**TimestampMixin**:
- created_at, updated_at with server defaults

**Engine Configuration**:
```python
engine = create_engine(
    get_database_url(),
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    echo=False,
)
```

### 5. `backend/app/schemas.py`

**Purpose**: Pydantic request/response schemas

**Schemas**:
- `UserBase` – full_name, email, role, is_active
- `UserCreate` – UserBase + password
- `UserUpdate` – full_name
- `UserPasswordChange` – current_password, new_password
- `UserRoleUpdate` – role
- `UserResponse` – id, full_name, email, role, is_active, created_at, updated_at
- `TokenResponse` – access_token, token_type
- `MessageResponse` – message

### 6. `backend/app/services/user_service.py`

**Purpose**: User business logic layer

**Responsibilities**:
- User CRUD operations
- Password change with current password verification
- User activation/deactivation
- Role updates with last admin protection

**Functions**:
- `get_user_by_id(db, user_id)` – Get user by ID
- `get_user_by_email(db, email)` – Get user by email
- `get_users(db, skip, limit)` – List users with pagination
- `create_user(db, user_data)` – Create new user (with duplicate email check)
- `update_user_profile(db, user, user_data)` – Update profile
- `change_user_password(db, user, password_data)` – Change password
- `update_user_active_status(db, user_id, is_active)` – Toggle active
- `update_user_role(db, user_id, role_data)` – Update role
- `can_delete_user(db, user_id)` – Check if deletion is allowed (last admin protection)

### 7. `backend/app/routes/users.py`

**Purpose**: User management API routes

**Routes**:
- `GET /api/users` – List users (ADMIN only)
- `POST /api/users` – Create user (ADMIN only)
- `GET /api/users/{user_id}` – Get user (owner or ADMIN)
- `PATCH /api/users/{user_id}/active` – Toggle active (ADMIN only)
- `PUT /api/users/{user_id}/role` – Update role (ADMIN only)

**Authorization**: All routes use `get_current_admin_user` dependency except `GET /api/users/{user_id}` which uses `get_current_active_user` with ownership check.

---

## Database Models

### User Table

Defined in `backend/app/database.py`:

| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PK, autoincrement |
| full_name | VARCHAR(100) | NOT NULL |
| email | VARCHAR(254) | UNIQUE, NOT NULL, indexed |
| hashed_password | VARCHAR(255) | NOT NULL |
| role | VARCHAR(20) | NOT NULL, default 'EMPLOYEE' |
| is_active | BOOLEAN | NOT NULL, default True |
| created_at | DATETIME tz | NOT NULL, server default |
| updated_at | DATETIME tz | NOT NULL, server default, on update |

### Role Table

Defined in `backend/app/database.py`:

| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PK, autoincrement |
| name | VARCHAR(20) | UNIQUE, NOT NULL, indexed |
| description | VARCHAR(100) | Nullable |
| created_at | DATETIME tz | NOT NULL, server default |
| updated_at | DATETIME tz | NOT NULL, server default, on update |

**Note**: The `users.role` column stores a string but has no foreign key constraint to `roles.name`.

---

## Alembic Migrations

**Location**: `backend/alembic/`

**Files**:
- `alembic.ini` – Configuration
- `env.py` – Migration environment (fixed `op` import issue)
- `script.py.mako` – Migration template

**Status**: No migration version files exist in `alembic/versions/`. The `alembic upgrade head` command will not create any tables because no migration has been generated with `alembic revision --autogenerate`.

**Migration Template** (`script.py.mako`):
Creates `users` and `roles` tables with all columns, indexes, and constraints described above.

---

## Dependencies

**File**: `backend/requirements.txt`

| Package | Version | Purpose |
|---------|---------|---------|
| fastapi | ==0.110.0 | Web framework |
| uvicorn[standard] | ==0.27.0 | ASGI server |
| sqlalchemy | ==2.0.29 | ORM |
| alembic | ==1.13.0 | Migrations |
| psycopg2-binary | ==2.9.9 | PostgreSQL driver |
| pydantic | ==2.7.4 | Validation |
| pydantic-settings | ==2.2.1 | Settings management |
| python-dotenv | ==1.0.0 | .env loading |
| argon2-cffi | ==23.1.0 | Password hashing |
| python-jose[cryptography] | ==3.3.0 | JWT |
| python-multipart | ==0.0.9 | Form parsing |
| email-validator | ==2.2.0 | Email validation |
| pytest | ==7.4.3 | Testing |
| pytest-asyncio | ==0.23.5 | Async testing |
| httpx | ==0.27.0 | HTTP client for tests |
| structlog | ==24.1.0 | Structured logging |
| mypy | ==1.8.0 | Type checking |

---

## Tests

**Location**: `backend/tests/`

**Test Files**:
- `test_basic.py` – 2 tests (settings, database URL format)
- `test_auth.py` – 23 tests (password hashing, authentication, JWT, user CRUD, authorization)

**Test Results**: 25/25 passed

**Test Database**: In-memory SQLite (`sqlite:///:memory:`)

**Test Coverage**:
- Settings loading and validation
- Database URL format
- Argon2id password hashing and verification
- Valid/invalid/unknown/inactive user authentication
- JWT creation, verification, tampering rejection
- User creation, duplicate email rejection
- User CRUD operations (get by ID, get by email, list, update profile, change password)
- User activation/deactivation
- Role updates
- Authorization (employee vs admin access)

---

## Running the Backend

**Local Development**:
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**Docker**:
```bash
docker compose up -d backend
```

**Health Check**:
```bash
curl http://localhost:8000/health/
```

**API Documentation**:
```bash
curl http://localhost:8000/docs
```

---

## Known Backend Issues

| Issue | File | Severity |
|-------|------|----------|
| `SECRET_KEY` default is weak | `config.py` | Medium (must change in production) |
| No rate limiting on `/token` | `auth.py` | Medium (AGENTS.md Section 6 requires it) |
| No server-side token revocation | `auth.py` | Medium (JWT stateless) |
| `users.role` has no FK to `roles.name` | `database.py` | Low (data integrity) |
| Pydantic V1 `class Config` used | `schemas.py` | Low (deprecated warning) |
| `declarative_base()` deprecated | `database.py` | Low (SQLAlchemy 2.0 warning) |
| No `SECRET_KEY` in docker-compose.yml | `docker-compose.yml` | Medium (backend won't have proper secret in Docker) |