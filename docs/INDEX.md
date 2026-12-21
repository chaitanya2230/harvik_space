# harvik_space – Documentation Index

This is the main entry point for all harvik_space technical documentation.

## Zero-Cost Cloud Operations Runbooks (`docs/operations/` — Oracle Cloud Always Free VM, Single-Origin)

| Document | Description | Status |
|----------|-------------|--------|
| [DEPLOYMENT_ARCHITECTURE.md](./operations/DEPLOYMENT_ARCHITECTURE.md) | Option 1 ₹0 topology: Caddy + Nginx/Vite + FastAPI + Postgres + Redis + LiveKit on OCI VM | Current |
| [DEPLOYMENT_GUIDE.md](./operations/DEPLOYMENT_GUIDE.md) | Step-by-step OCI VM Docker Compose (`docker-compose.prod.yml`) deployment & rollback runbook | Current |
| [PRODUCTION_ENVIRONMENT.md](./operations/PRODUCTION_ENVIRONMENT.md) | Single-origin `.env` variables, same-origin `VITE_*` & `LIVEKIT_PUBLIC_URL` guards | Current |
| [DNS_AND_DOMAIN_SETUP.md](./operations/DNS_AND_DOMAIN_SETUP.md) | Temporary address mode (zero DNS changes now) & deferred company DNS checklist | Current |
| [DOMAIN_MIGRATION_GUIDE.md](./operations/DOMAIN_MIGRATION_GUIDE.md) | Temporary VM address tradeoffs (HTTP IP vs `sslip.io`) & future migration to company domains | Current |
| [SECURITY_CHECKLIST.md](./operations/SECURITY_CHECKLIST.md) | Verified dependency/secret/header hardening + pre-cutover gates | Current |
| [BACKUP_AND_RECOVERY.md](./operations/BACKUP_AND_RECOVERY.md) | Off-VM `scp` backup schedule, volume archiving, non-destructive restore drill | Current |
| [PRODUCTION_TEST_REPORT.md](./operations/PRODUCTION_TEST_REPORT.md) | Observed local/Docker readiness results vs. cloud tests marked BLOCKED | Current |
| [FREE_TIER_LIMITATIONS.md](./operations/FREE_TIER_LIMITATIONS.md) | Verified OCI Always Free limits, Vercel Hobby commercial restriction, meeting caps | Current |
| [FUTURE_SCALING_AND_SPENDING.md](./operations/FUTURE_SCALING_AND_SPENDING.md) | ₹0 baseline vs. future scaling thresholds & dated spending register | Current |
| [TROUBLESHOOTING.md](./operations/TROUBLESHOOTING.md) | OCI capacity, LiveKit UDP/NAT, Caddy TLS, startup secret guard & idle policy | Current |

## Production Deployment & Operations Handbook (`docs/handbook/` — Current)

| Document | Description | Status |
|----------|-------------|--------|
| [USER_GUIDE.md](./USER_GUIDE.md) | Step-by-step Administrator, Employee & Meeting User Guide | Current |
| [PROJECT_ARCHITECTURE_AND_DATA_FLOW.md](./handbook/PROJECT_ARCHITECTURE_AND_DATA_FLOW.md) | Live system diagram, boundaries, auth/meeting/chat data flows | Current |
| [COMPLETE_REPOSITORY_STRUCTURE.md](./handbook/COMPLETE_REPOSITORY_STRUCTURE.md) | Complete repository file tree and directory responsibilities | Current |
| [MODULE_AND_COMPONENT_REFERENCE.md](./handbook/MODULE_AND_COMPONENT_REFERENCE.md) | Backend/frontend module map & safe developer extension guide | Current |
| [API_AND_DATABASE_REFERENCE.md](./handbook/API_AND_DATABASE_REFERENCE.md) | All REST/WS endpoints and 12-table PostgreSQL schema | Current |
| [ENVIRONMENT_VARIABLE_REFERENCE.md](./handbook/ENVIRONMENT_VARIABLE_REFERENCE.md) | Complete `.env` & production secret validation reference | Current |
| [ZERO_COST_DEPLOYMENT_GUIDE.md](./handbook/ZERO_COST_DEPLOYMENT_GUIDE.md) | Strict `₹0` provider audit & company Linux deployment steps | Current |
| [DEPLOYMENT_AND_ROLLBACK_GUIDE.md](./handbook/DEPLOYMENT_AND_ROLLBACK_GUIDE.md) | Release checklist, deploy commands, and rollback procedures | Current |
| [DAILY_OPERATIONS_GUIDE.md](./handbook/DAILY_OPERATIONS_GUIDE.md) | Daily health checks, user provisioning, audit log review | Current |
| [BACKUP_AND_RECOVERY_GUIDE.md](./handbook/BACKUP_AND_RECOVERY_GUIDE.md) | `pg_dump`/volume backup cron & verified restore drill | Current |
| [SECURITY_AND_ACCESS_CONTROL_GUIDE.md](./handbook/SECURITY_AND_ACCESS_CONTROL_GUIDE.md) | Argon2id, PyJWT, Redis revocation, RBAC, IDOR, file security | Current |
| [MONITORING_AND_TROUBLESHOOTING.md](./handbook/MONITORING_AND_TROUBLESHOOTING.md) | Health endpoints, `structlog`, and diagnostic runbook | Current |
| [SCALING_AND_FUTURE_ARCHITECTURE.md](./handbook/SCALING_AND_FUTURE_ARCHITECTURE.md) | Growth plan for 50–100, 100–250, 250–500, and 500+ staff | Current |
| [FUTURE_SPENDING_AND_UPGRADE_REGISTER.md](./handbook/FUTURE_SPENDING_AND_UPGRADE_REGISTER.md) | Dated (`2026-12-20`) upgrade trigger & official pricing register | Current |
| [KNOWN_ISSUES_AND_LIMITATIONS.md](./handbook/KNOWN_ISSUES_AND_LIMITATIONS.md) | Verified capacity ceilings, blocked external checks, trade-offs | Current |
| [FINAL_DEPLOYMENT_READINESS_REPORT.md](./handbook/FINAL_DEPLOYMENT_READINESS_REPORT.md) | 14-point deployment acceptance gate & readiness verdict | Current |

---

## Historical Phase 1–2 Documentation Index (`docs/` — Preserved)

| Document | Description | Status |
|----------|-------------|--------|
| [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) | Project purpose, scope, and current status | Complete |
| [TECH_STACK.md](./TECH_STACK.md) | Technology stack with implementation files | Complete |
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | System architecture with Mermaid diagrams | Complete |
| [FOLDER_STRUCTURE.md](./FOLDER_STRUCTURE.md) | Complete repository file tree and descriptions | Complete |
| [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) | Database schema, tables, migrations, ER diagrams | Complete |
| [API_REFERENCE.md](./API_REFERENCE.md) | All implemented API endpoints with parameters and responses | Complete |
| [AUTHENTICATION_AND_SECURITY.md](./AUTHENTICATION_AND_SECURITY.md) | Auth, JWT, passwords, security analysis, limitations | Complete |
| [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md) | Frontend pages, components, Redux, routing | Complete |
| [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md) | Backend modules, routes, services, configuration | Complete |
| [INSTALLATION_AND_SETUP.md](./INSTALLATION_AND_SETUP.md) | Step-by-step local development setup guide | Complete |
| [TESTING_AND_VERIFICATION.md](./TESTING_AND_VERIFICATION.md) | Test results, status matrix, executed commands | Complete |
| [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) | Development and production deployment considerations | Complete |
| [PROJECT_STATUS.md](./PROJECT_STATUS.md) | Module status matrix and evidence | Complete |
| [PROJECT_ROADMAP.md](./PROJECT_ROADMAP.md) | Phases 3-7 planned development | Complete |

---

## Quick Navigation

### Getting Started
1. [Project Overview](./PROJECT_OVERVIEW.md) – Understand what harvik_space is
2. [Installation and Setup](./INSTALLATION_AND_SETUP.md) – Get running locally
3. [Project Status](./PROJECT_STATUS.md) – See what's implemented vs. planned

### Development Reference
4. [System Architecture](./SYSTEM_ARCHITECTURE.md) – Understand the design
5. [API Reference](./API_REFERENCE.md) – Learn the backend endpoints
6. [Frontend Documentation](./FRONTEND_DOCUMENTATION.md) – Learn the UI
7. [Backend Documentation](./BACKEND_DOCUMENTATION.md) – Learn the server
8. [Database Design](./DATABASE_DESIGN.md) – Understand the data model
9. [Authentication and Security](./AUTHENTICATION_AND_SECURITY.md) – Understand auth/security

### Operations
10. [Testing and Verification](./TESTING_AND_VERIFICATION.md) – See test results
11. [Deployment Guide](./DEPLOYMENT_GUIDE.md) – Deployment considerations
12. [Technology Stack](./TECH_STACK.md) – All technologies used
13. [Project Roadmap](./PROJECT_ROADMAP.md) – Future phases

---

## Repository Location

All source code is in:
- `C:\Users\CHAITANYA\OneDrive\Desktop\zoom\harvik_space\`

## Version

- Project: harvik_space
- Phase 1: Project Foundation & Infrastructure (Complete)
- Phase 2: UI/UX, Authentication & User Management (Complete)
- Phase 3+: Not started