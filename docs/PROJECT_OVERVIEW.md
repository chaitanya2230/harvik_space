# harvik_space – Project Overview

## Project Name
**harvik_space**

## Project Purpose
harvik_space is a workplace communication platform being developed for Harvik Technologies. It is a browser-based application that provides employee communication and collaboration features.

## Business Requirements
The product includes the following business capabilities:

- Employee authentication and profiles
- Video and audio meetings
- Direct and group team chat
- Meeting creation, scheduling, invitations and history
- File sharing
- Notifications
- Basic administration and audit visibility

## Target Users
- Harvik Technologies employees
- Company administrators managing user accounts and roles

## Main Objectives
- Build an original Harvik Technologies product and user experience
- Design the platform to scale with measured demand (no hardcoded participant limits)
- Maintain separation between application backend and media infrastructure
- Enforce authorization on the backend for every protected resource
- Store live media outside of ordinary FastAPI request handlers (via LiveKit in future phases)

## Current Development Status

| Phase | Name | Status |
|-------|------|--------|
| Phase 1 | Project Foundation & Infrastructure | Complete |
| Phase 2 | UI/UX, Authentication & User Management | Complete |
| Phase 3 | LiveKit Video Conferencing | Not started |
| Phase 4 | Team Chat | Not started |
| Phase 5 | Meeting Management, Calendar, Files, Notifications | Not started |
| Phase 6 | Administration, Security, Monitoring | Not started |
| Phase 7 | Full Testing, Optimization, Production Deployment | Not started |

## Implemented Features (Phase 1 & 2)

### Phase 1 – Foundation
- Docker Compose environment with 4 services (frontend, backend, PostgreSQL, Redis)
- Bridge Docker network (`harvik_space_net`)
- Persistent Docker volumes (`postgres_data`, `redis_data`)
- Health checks for all services
- Environment-based credentials (no hardcoded secrets)
- CORS configured via environment variables
- Structured logging (structlog with JSON output)
- Error handling with structured responses
- GitHub Actions CI pipeline
- `.env` gitignored, `.env.example` with placeholder values

### Phase 2 – Authentication & User Management

#### Backend
- **Login**: `POST /token` – accepts email/password, returns JWT access token
- **Logout**: `POST /logout` – client-side token removal (stateless JWT)
- **JWT authentication**: HS256 signing, 15-minute expiration, token verification on protected routes
- **Password hashing**: Argon2id via `argon2-cffi`
- **Database models**: `User` (id, full_name, email, hashed_password, role, is_active, created_at, updated_at) and `Role` (id, name, description)
- **Alembic migrations**: Initial migration creating `users` and `roles` tables
- **User management routes**: List users, create user, view user, toggle active status, update role
- **Profile routes**: Get profile, update profile, change password
- **Role-based access control**: ADMIN and EMPLOYEE roles enforced on backend
- **Pydantic schemas**: Request/response validation for all endpoints

#### Frontend
- **LoginPage**: Email/password form with error handling
- **DashboardPage**: Welcome message, profile summary, upcoming meetings (placeholder), recent conversations (placeholder), quick actions (placeholder)
- **ProfilePage**: View and update own profile
- **UserManagementPage**: Admin: list users, add user, toggle active, change role
- **SettingsPage**: Update profile, change password
- **Redux state management**: `authSlice` with `isAuthenticated`, `token`, `user` state
- **Protected routes**: Redirect unauthenticated users to login
- **API communication**: Axios with Bearer token authorization header

## Planned Features (Not Implemented)

The following features belong to future phases and are NOT part of the current implementation:

- LiveKit video conferencing (Phase 3)
- Team chat and real-time messaging (Phase 4)
- Meeting management, scheduling, calendar integration (Phase 5)
- File sharing (Phase 5)
- Notifications (Phase 5)
- Advanced administration and audit logging (Phase 6)
- Full production testing, load testing, optimization (Phase 7)

## Project Boundaries

- **In scope for current phases**: Authentication, user management, role-based authorization, basic UI pages, Docker infrastructure, CI/CD pipeline
- **Out of scope (future phases)**: Video meetings, team chat, file sharing, calendar integration, notifications, AI features, recording/transcription
- **Explicitly prohibited**: Anonymous access, public meetings, removing authentication, hardcoded participant limits

## Architectural Decisions (from AGENTS.md)

| Area | Decision |
|------|---------|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| UI primitives | shadcn/ui where useful |
| Backend | Python, FastAPI |
| Media infrastructure | Self-hosted LiveKit Server (Phase 3+) |
| Meeting client | LiveKit React/client SDK (Phase 3+) |
| Media transport | WebRTC (Phase 3+) |
| Primary database | PostgreSQL |
| ORM | SQLAlchemy |
| Database migrations | Alembic |
| Application real-time events | FastAPI WebSockets |
| Cache / coordination | Redis |
| File storage | Private S3-compatible object storage |
| Version control / CI | GitHub and GitHub Actions |