# harvik_space – Technology Stack

This document lists all technologies actually implemented in the harvik_space project. Technologies planned for future phases are clearly distinguished.

## Implemented Technologies

| Category | Technology | Version | Why Used | Where Used | Responsibility | Implementation Files |
|----------|-----------|---------|----------|------------|----------------|---------------------|
| Frontend Framework | React | ^18.3.0 | UI component library | Frontend | Render UI, manage component state | `frontend/src/*.tsx` |
| Frontend Language | TypeScript | ^5.5.0 | Type-safe JavaScript | Frontend | Type checking, interfaces | `frontend/src/*.tsx`, `frontend/src/redux/*.ts` |
| Build Tool | Vite | ^5.2.11 | Fast dev server and production build | Frontend | Bundle, serve, hot reload | `frontend/vite.config.ts` |
| CSS Framework | Tailwind CSS | ^3.4.0 | Utility-first styling | Frontend | Component styling | `frontend/tailwind.config.js`, `frontend/src/index.css` |
| State Management | Redux Toolkit | (declared in imports) | Centralized state | Frontend | Auth state (`isAuthenticated`, `token`, `user`) | `frontend/src/redux/authSlice.ts`, `frontend/src/redux/store.ts` |
| HTTP Client | Axios | ^1.7.2 | API requests | Frontend | Communicate with FastAPI backend | `frontend/src/*.tsx` |
| Routing | React Router DOM | ^6.25.0 | Client-side routing | Frontend | Page navigation | `frontend/src/App.tsx` |
| Backend Framework | FastAPI | ==0.110.0 | Python web framework | Backend | HTTP API, routing, middleware | `backend/app/main.py` |
| Backend Language | Python | 3.12 | Application logic | Backend | Business logic, API handlers | `backend/app/*.py` |
| ASGI Server | uvicorn | ==0.27.0 | Production server | Backend | Serve FastAPI app | `backend/Dockerfile` |
| ORM | SQLAlchemy | ==2.0.29 | Database abstraction | Backend | Database models, queries | `backend/app/database.py` |
| Database Migrations | Alembic | ==1.13.0 | Schema versioning | Backend | Create/alter database tables | `backend/alembic/` |
| Configuration | Pydantic Settings | ==2.2.1 | Environment-based config | Backend | Settings from env vars | `backend/app/config.py` |
| Validation | Pydantic | ==2.7.4 | Request/response schemas | Backend | Data validation | `backend/app/schemas.py` |
| Password Hashing | argon2-cffi | (added) | Secure password hashing | Backend | Argon2id hashing/verification | `backend/app/database.py`, `backend/app/auth.py` |
| JWT | python-jose | (added) | Token signing/verification | Backend | Access token creation/decoding | `backend/app/auth.py` |
| Multipart Form | python-multipart | (added) | Form data parsing | Backend | OAuth2 form login | `backend/app/auth.py` |
| Email Validation | email-validator | (added) | Email format validation | Backend | EmailStr validation | `backend/app/schemas.py` |
| Primary Database | PostgreSQL | 15 (Docker image) | Durable data storage | Infrastructure | Users, roles, application data | `docker-compose.yml` |
| Cache / Coordination | Redis | 7 (Docker image) | Ephemeral state, health checks | Infrastructure | Cache, rate limiting (future) | `docker-compose.yml` |
| Containerization | Docker | v29.8.2 (CLI) | Container runtime | Infrastructure | Run services in isolated containers | `backend/Dockerfile`, `frontend/Dockerfile` |
| Orchestration | Docker Compose | v5.5.1 (CLI) | Multi-service management | Infrastructure | Define and run 4 services | `docker-compose.yml` |
| CI/CD | GitHub Actions | (workflow file) | Automated testing | CI/CD | Lint, type-check, build, test | `.github/workflows/ci.yml` |
| Structured Logging | structlog | ==24.1.0 | JSON logging | Backend | Structured application logs | `backend/app/main.py` |
| Environment Management | python-dotenv | ==1.0.0 | Load .env files | Backend | Load environment variables | `backend/app/config.py` |

## Technologies Planned (NOT Implemented)

The following technologies are referenced in AGENTS.md as authoritative decisions but are NOT implemented in the current codebase:

| Technology | Planned Phase | Purpose | Status |
|------------|--------------|---------|--------|
| LiveKit Server | Phase 3 | WebRTC signaling and SFU media routing | Not implemented |
| LiveKit React/client SDK | Phase 3 | Meeting client | Not implemented |
| WebRTC | Phase 3 | Media transport | Not implemented |
| FastAPI WebSockets | Phase 4+ | Application real-time events | Not implemented |
| S3-compatible object storage | Phase 5+ | File storage | Not implemented |

## Version Pinning Notes

- Backend dependencies are pinned to specific versions in `backend/requirements.txt`
- Frontend dependencies use caret ranges (`^`) in `frontend/package.json`
- Docker images use specific tags: `postgres:15-alpine`, `redis:7-alpine`, `node:20-alpine`, `python:3.12-slim`, `nginx:alpine`

## Missing Dependencies (Frontend)

The frontend imports several packages that are NOT listed in `frontend/package.json`:
- `@reduxjs/toolkit` – imported in `redux/authSlice.ts` and `redux/store.ts`
- `react-bootstrap` – imported in `DashboardPage.tsx` and `UserManagementPage.tsx`
- `react-icons/fi` – imported in `UserManagementPage.tsx`
- `react-redux` – imported in `App.tsx`

These must be installed before the frontend can build.