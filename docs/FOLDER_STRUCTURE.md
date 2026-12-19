# harvik_space – Complete Folder Structure

This document describes the actual current repository structure. All files and folders listed exist in the repository.

## Repository Tree

```
harvik_space/
├── AGENTS.md                                    # Mandatory project instructions
├── README.md                                    # Project documentation (updated)
├── .gitignore                                   # Git ignore rules
├── .env.example                                 # Environment variable examples (placeholders only)
├── docker-compose.yml                           # Docker Compose orchestration (4 services)
├── PHASE1_COMPLETION_REPORT.md                  # Phase 1 completion report
├── PHASE1_FINAL_DELIVERABLE.md                  # Phase 1 final deliverable
├── PHASE1_FINAL_VERIFICATION_REPORT.md          # Phase 1 final verification report
├── PHASE1_TEST_REPORT.md                        # Phase 1 test report
├── PHASE2_COMPLETION_REPORT.md                  # Phase 2 completion report
├── PHASE_FINAL_VERIFICATION_REPORT.md           # Combined final verification report
│
├── backend/                                     # FastAPI backend application
│   ├── Dockerfile                               # Backend container image (python:3.12-slim)
│   ├── requirements.txt                         # Python dependencies
│   ├── alembic.ini                              # Alembic migration configuration
│   ├── alembic/                                 # Alembic migration framework
│   │   ├── env.py                               # Migration environment (fixed op import)
│   │   └── script.py.mako                       # Migration template
│   ├── app/                                     # Application source code
│   │   ├── __pycache__/                         # Python cache (auto-generated)
│   │   ├── config.py                            # Pydantic settings (env-based configuration)
│   │   ├── database.py                          # SQLAlchemy models (User, Role), engine, session
│   │   ├── main.py                              # FastAPI app entry point, CORS, route inclusion
│   │   ├── auth.py                              # Authentication (JWT, login/logout, profile routes)
│   │   ├── schemas.py                           # Pydantic request/response schemas
│   │   ├── routes/                              # API route modules
│   │   │   └── users.py                         # User management routes
│   │   └── services/                            # Business logic layer
│   │       └── user_service.py                  # User CRUD, password change, role updates
│   └── tests/                                   # Backend test suite
│       ├── __pycache__/                         # Python cache (auto-generated)
│       ├── test_basic.py                        # Basic settings tests (2 tests, passed)
│       └── test_auth.py                         # Authentication tests (23 tests, passed)
│
├── frontend/                                    # React frontend application
│   ├── Dockerfile                               # Frontend container image (node:20-alpine + nginx)
│   ├── package.json                             # Node.js dependencies and scripts
│   ├── tsconfig.json                            # TypeScript configuration (strict mode)
│   ├── vite.config.ts                           # Vite build configuration
│   ├── tailwind.config.js                       # Tailwind CSS configuration
│   └── src/                                     # Frontend source code
│       ├── App.tsx                              # Main application component (routing)
│       ├── index.css                            # Tailwind CSS directives
│       ├── main.tsx                             # React entry point
│       ├── LoginPage.tsx                        # Login page
│       ├── DashboardPage.tsx                    # Dashboard page (placeholders)
│       ├── ProfilePage.tsx                      # Profile page
│   .   ├── UserManagementPage.tsx               # User management page (admin)
│       ├── SettingsPage.tsx                     # Settings page
│       └── redux/                               # Redux state management
│           ├── authSlice.ts                     # Authentication state slice
│           └── store.ts                         # Redux store configuration
│
├── docs/                                        # Project documentation
│   ├── INDEX.md                                 # Documentation entry point
│   ├── PROJECT_OVERVIEW.md                      # Project overview
│   ├── TECH_STACK.md                            # Technology stack
│   ├── SYSTEM_ARCHITECTURE.md                   # System architecture
│   ├── FOLDER_STRUCTURE.md                      # This file
│   ├── DATABASE_DESIGN.md                       # Database design
│   ├── API_REFERENCE.md                         # API reference
│   ├── AUTHENTICATION_AND_SECURITY.md           # Auth and security documentation
│   ├── FRONTEND_DOCUMENTATION.md                # Frontend documentation
│   ├── BACKEND_DOCUMENTATION.md                 # Backend documentation
│   ├── INSTALLATION_AND_SETUP.md                # Installation guide
│   ├── TESTING_AND_VERIFICATION.md              # Testing results
│   ├── DEPLOYMENT_GUIDE.md                      # Deployment guide
│   ├── PROJECT_STATUS.md                        # Project status matrix
│   └── PROJECT_ROADMAP.md                       # Future roadmap
│
├── infrastructure/                              # Infrastructure configuration
│   └── docker/                                  # Docker infrastructure (empty)
│
└── .github/
    └── workflows/
        └── ci.yml                               # GitHub Actions CI pipeline
```

## File Descriptions by Category

### Root Configuration Files

| File | Purpose | Responsibility |
|------|---------|----------------|
| `AGENTS.md` | Mandatory project instructions | Project rules, coding standards, testing requirements, security requirements |
| `README.md` | Project documentation | Overview, stack, prerequisites, quick start, health endpoints |
| `.gitignore` | Git ignore rules | Excludes `.env`, `node_modules/`, `dist/`, `build/`, `coverage/`, editor files |
| `.env.example` | Environment variable examples | Placeholder values for all configuration (no real secrets) |
| `docker-compose.yml` | Docker Compose orchestration | Defines 4 services, bridge network, volumes, health checks, dependencies |
| `PHASE1_COMPLETION_REPORT.md` | Phase 1 completion report | Summary of Phase 1 implementation |
| `PHASE1_TEST_REPORT.md` | Phase 1 test report | Test results and evidence |
| `PHASE1_FINAL_VERIFICATION_REPORT.md` | Phase 1 final verification | Verification results |
| `PHASE1_FINAL_DELIVERABLE.md` | Phase 1 final deliverable | Deliverable summary |
| `PHASE2_COMPLETION_REPORT.md` | Phase 2 completion report | Summary of Phase 2 implementation |
| `PHASE_FINAL_VERIFICATION_REPORT.md` | Combined verification report | Combined Phase 1 & 2 verification |

### Backend Application Files

| File | Purpose | Responsibility | Dependencies |
|------|---------|----------------|--------------|
| `backend/Dockerfile` | Container image | Build Python 3.12-slim image with dependencies | `requirements.txt`, `app/` |
| `backend/requirements.txt` | Python dependencies | List all required packages | Installed in Docker/build |
| `backend/alembic.ini` | Alembic config | Configure migration environment | `alembic/env.py` |
| `backend/alembic/env.py` | Migration environment | Configure Alembic to use SQLAlchemy models | `app.database.Base` |
| `backend/alembic/script.py.mako` | Migration template | Template for new migration files | Alembic framework |
| `backend/app/config.py` | Pydantic settings | Load configuration from environment variables | `.env` file, env vars |
| `backend/app/database.py` | SQLAlchemy models | Define User and Role models, engine, session | `app.config` |
| `backend/app/main.py` | FastAPI application | Create app, add CORS, include routes | `app.config`, `app.auth`, `app.routes.users` |
| `backend/app/auth.py` | Authentication | JWT token creation/verification, login/logout, profile routes | `app.config`, `app.database`, `app.schemas`, `app.services.user_service` |
| `backend/app/schemas.py` | Pydantic schemas | Request/response validation models | Pydantic |
| `backend/app/routes/users.py` | User routes | CRUD endpoints for user management | `app.auth`, `app.database`, `app.schemas`, `app.services.user_service` |
| `backend/app/services/user_service.py` | User business logic | CRUD operations, password change, role updates | `app.database`, `app.schemas` |

### Backend Test Files

| File | Purpose | Tests |
|------|---------|-------|
| `backend/tests/test_basic.py` | Basic settings tests | `test_settings_exist`, `test_database_url_format` (2 tests, passed) |
| `backend/tests/test_auth.py` | Authentication tests | 23 tests covering password hashing, login, JWT, user CRUD, authorization (all passed) |

### Frontend Application Files

| File | Purpose | Responsibility | Issues |
|------|---------|----------------|--------|
| `frontend/Dockerfile` | Container image | Multi-stage build (npm + nginx) | Missing `package-lock.json` |
| `frontend/package.json` | Node.js dependencies | List packages and scripts | Missing `@reduxjs/toolkit`, `react-bootstrap`, `react-icons`, `react-redux` |
| `frontend/tsconfig.json` | TypeScript config | Strict type checking | Invalid option `useUnknownInCastBox` |
| `frontend/vite.config.ts` | Vite config | Build and dev server configuration | Missing React plugin path alias |
| `frontend/tailwind.config.js` | Tailwind config | CSS utility configuration | Missing `postcss.config.js` |
| `frontend/src/main.tsx` | React entry point | Mount App component | No Redux Provider, no BrowserRouter |
| `frontend/src/App.tsx` | Main component | Routing and layout | Broken imports, unused ProtectedRoute, no Routes |
| `frontend/src/index.css` | CSS | Tailwind directives | OK |
| `frontend/src/LoginPage.tsx` | Login page | Email/password authentication | Imports non-existent `components/ui`, posts to `/api/token` |
| `frontend/src/DashboardPage.tsx` | Dashboard page | Dashboard UI | Imports react-bootstrap, `<Button>` not imported |
| `frontend/src/ProfilePage.tsx` | Profile page | View/update profile | Imports non-existent `components/ui`, `<Spinner>` not imported |
| `frontend/src/UserManagementPage.tsx` | User management | Admin user CRUD | Imports react-bootstrap, react-icons, API endpoints may not match |
| `frontend/src/SettingsPage.tsx` | Settings page | Profile/password settings | Imports non-existent `components/ui`, `<Spinner>` not imported |
| `frontend/src/redux/authSlice.ts` | Auth state | Authentication state management | OK |
| `frontend/src/redux/store.ts` | Redux store | Store configuration | Fixed syntax error |

### Documentation Files

| File | Purpose |
|------|---------|
| `docs/INDEX.md` | Documentation entry point |
| `docs/PROJECT_OVERVIEW.md` | Project overview |
| `docs/TECH_STACK.md` | Technology stack |
| `docs/SYSTEM_ARCHITECTURE.md` | System architecture |
| `docs/FOLDER_STRUCTURE.md` | This file |
| `docs/DATABASE_DESIGN.md` | Database design |
| `docs/API_REFERENCE.md` | API reference |
| `docs/AUTHENTICATION_AND_SECURITY.md` | Authentication and security |
| `docs/FRONTEND_DOCUMENTATION.md` | Frontend documentation |
| `docs/BACKEND_DOCUMENTATION.md` | Backend documentation |
| `docs/INSTALLATION_AND_SETUP.md` | Installation guide |
| `docs/TESTING_AND_VERIFICATION.md` | Testing results |
| `docs/DEPLOYMENT_GUIDE.md` | Deployment guide |
| `docs/PROJECT_STATUS.md` | Project status |
| `docs/PROJECT_ROADMAP.md` | Future roadmap |

### CI/CD

| File | Purpose |
|------|---------|
| `.github/workflows/ci.yml` | GitHub Actions pipeline with frontend, backend, and Docker validation jobs |

### Empty Directories

| Directory | Purpose | Status |
|-----------|---------|--------|
| `docs/` | Project documentation | Populated with 15 markdown files |
| `infrastructure/docker/` | Infrastructure Docker configs | Empty (no files) |
| `backend/alembic/versions/` | Migration version files | Empty (no migration files generated) |

## Missing Files (Referenced but Not Present)

The following files are imported or referenced in the source code but do not exist:

| Referenced In | Missing File | Impact |
|---------------|-------------|--------|
| `frontend/src/LoginPage.tsx` | `components/ui` (Alert, Button, Input, Form, Label) | Build error |
| `frontend/src/LoginPage.tsx` | `components/Sidebar` | Build error |
| `frontend/src/LoginPage.tsx` | `components/Header` | Build error |
| `frontend/src/ProfilePage.tsx` | `components/ui` | Build error |
| `frontend/src/SettingsPage.tsx` | `components/ui` | Build error |
| `frontend/src/DashboardPage.tsx` | `react-bootstrap` (Container, Row, Col, Alert, Spinner, Button) | Build error |
| `frontend/src/UserManagementPage.tsx` | `react-bootstrap` | Build error |
| `frontend/src/UserManagementPage.tsx` | `react-icons/fi` | Build error |
| `frontend/src/App.tsx` | `components/Sidebar`, `components/Header` | Build error |
| `frontend/src/redux/authSlice.ts` | `@reduxjs/toolkit` (not in package.json) | Build error |
| `frontend/src/redux/store.ts` | `@reduxjs/toolkit` (not in package.json) | Build error |
| `frontend/src/App.tsx` | `react-redux` (not in package.json) | Build error |
| `frontend/src/main.tsx` | Redux Provider, BrowserRouter | Runtime error |
| Project root | `index.html` (Vite entry point) | Build error |
| Project root | `postcss.config.js` (Tailwind CSS) | Build error |
| `backend/alembic/versions/` | Migration version files | `alembic upgrade head` will fail |