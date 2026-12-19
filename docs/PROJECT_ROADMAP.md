# harvik_space – Project Roadmap

This document outlines the planned development phases for harvik_space. Phases 1 and 2 are complete. Phases 3-7 are planned but not started.

## Completed Phases

### Phase 1: Project Foundation & Infrastructure ✅ Complete

- Docker Compose environment with 4 services
- FastAPI backend with SQLAlchemy, Alembic, Pydantic
- React + TypeScript + Vite + Tailwind CSS frontend
- GitHub Actions CI pipeline
- Environment-based configuration
- Structured logging and error handling

### Phase 2: UI/UX, Authentication & User Management ✅ Complete

- JWT authentication with Argon2id password hashing
- Role-based access control (ADMIN/EMPLOYEE)
- User management (CRUD, profile, password change)
- 5 frontend pages (Login, Dashboard, Profile, User Management, Settings)
- Redux state management
- Alembic migration framework

---

## Planned Phases

### Phase 3: LiveKit Video Conferencing

**Objectives**:
- Integrate self-hosted LiveKit Server for WebRTC signaling and SFU media routing
- Implement meeting creation, joining, and management
- Add audio/video controls, screen sharing, gallery/active-speaker layouts
- Implement pre-join camera/microphone selection and preview

**Planned Features**:
- LiveKit Server deployment (Docker)
- LiveKit React/client SDK integration
- Participant tokens (room-scoped, short-lived, minimum permissions)
- Meeting join/leave flow
- Audio/video controls (mute/unmute, camera on/off)
- Screen sharing
- Participant list and host controls
- Connection status and reconnection handling
- Gallery and active-speaker layouts

**Dependencies**:
- Phase 2 authentication (for meeting authorization)
- LiveKit server infrastructure (UDP/TURN support)
- WebRTC knowledge

**Architectural Integration**:
- Backend generates LiveKit tokens after authorizing meeting access
- Frontend connects to LiveKit using participant token from backend
- Meeting records persisted in PostgreSQL
- Redis for presence and coordination

**Deliverables**:
- Working video meetings with 2+ participants
- Meeting creation and scheduling API
- Participant token generation endpoint
- Basic meeting UI (join, controls, leave)

---

### Phase 4: Team Chat

**Objectives**:
- Implement direct and group team chat
- Persistent message history in PostgreSQL
- Real-time message delivery using WebSockets

**Planned Features**:
- Direct conversations (1-to-1)
- Group conversations
- Persistent message history
- Real-time message delivery (WebSockets)
- Unread state and timestamps
- Membership checks for read/send operations
- Message editing and deletion
- Conversation listing

**Dependencies**:
- Phase 2 authentication and user management
- PostgreSQL for message persistence
- Redis for presence and coordination (optional)
- FastAPI WebSockets

**Architectural Integration**:
- Chat messages stored in PostgreSQL
- WebSocket connections for real-time delivery
- Redis for online presence and typing indicators
- Authorization checks for every read/send operation

**Deliverables**:
- Direct and group chat UI
- Real-time message delivery
- Message history
- Unread count indicators

---

### Phase 5: Meeting Management, Calendar, Files, Notifications

**Objectives**:
- Complete meeting management (create, update, cancel, retrieve)
- File sharing functionality
- Notification system

**Planned Features**:

**Meeting Management**:
- Meeting creation, update, cancellation
- Meeting title, creator, schedule, timezone, status
- Participant membership management
- Meeting invitations and history
- Timezone-aware date/time handling

**File Sharing**:
- Attachments in conversations
- Private object storage (S3-compatible)
- File metadata in PostgreSQL, file bytes in object storage
- Authorized upload/download
- Safe file names, MIME/type validation, size limits
- Short-lived signed download URLs
- Malware scanning (when supported)

**Notifications**:
- In-app notifications for invitations, messages, reminders
- Read state management
- Email/push delivery (after approved provider selected)

**Dependencies**:
- Phase 3 video conferencing
- Phase 4 team chat
- Object storage (S3-compatible)
- Notification provider (email/push)

**Deliverables**:
- Complete meeting lifecycle management
- File upload/download with authorization
- In-app notification system

---

### Phase 6: Administration, Security, Monitoring

**Objectives**:
- Advanced administration features
- Enhanced security
- Monitoring and alerting

**Planned Features**:

**Administration**:
- Employee account and role management
- Basic usage and service-health visibility
- Audit logging for security-sensitive actions
- Admin dashboard with metrics

**Security**:
- Rate limiting on sensitive endpoints (login, token issuance, invitations, uploads)
- Input validation and injection resistance
- CSRF protections
- HTTPS/WSS enforcement
- Security scanning (dependencies, configuration)
- Password policy enforcement

**Monitoring**:
- Health checks, structured logs, metrics
- Alerting for service failures
- Performance monitoring
- Error tracking

**Dependencies**:
- All previous phases
- Monitoring infrastructure (Prometheus, Grafana, etc.)
- Security scanning tools

**Deliverables**:
- Admin dashboard
- Audit log API
- Rate limiting middleware
- Monitoring dashboards
- Alerting rules

---

### Phase 7: Full Testing, Optimization, Production Deployment

**Objectives**:
- Comprehensive testing
- Performance optimization
- Production deployment

**Planned Features**:

**Testing**:
- Load testing (progressively larger rooms, multiple simultaneous rooms)
- Browser compatibility testing
- Restrictive network testing with TURN
- Database backup restoration testing
- Service recovery testing
- Dependency and security scanning

**Performance**:
- CPU, memory, bandwidth measurement
- Packet loss, latency measurement
- Join time measurement
- Reconnect rate measurement
- Database performance optimization

**Production**:
- HTTPS/WSS configuration
- Secret management (deployment secret management)
- Backup and restore procedures
- Rollback procedures
- Incident response documentation
- Capacity profiling with measured results

**Dependencies**:
- All previous phases
- Production infrastructure (cloud provider, region)
- Monitoring and alerting
- Backup infrastructure

**Deliverables**:
- Tested capacity profile with measured results
- Production deployment documentation
- Backup and recovery procedures
- Incident response plan
- Performance benchmarks

---

## Phase Dependencies

```
Phase 1 (Foundation) → Phase 2 (Auth) → Phase 3 (Video) → Phase 4 (Chat) → Phase 5 (Meetings/Files/Notifications) → Phase 6 (Admin/Security/Monitoring) → Phase 7 (Testing/Production)
```

Each phase depends on the successful completion of all previous phases.

## Capacity Planning

**Important**: Per AGENTS.md Section 1, the platform must not hardcode a product-wide limit of 100 participants. Supported capacity must be established by realistic load testing in Phase 7.

**Do not claim**:
- Unlimited capacity
- 100 participant limit
- Production readiness without measured results

## Architectural Principles

1. **Backend and media infrastructure separate** (AGENTS.md Section 3)
2. **Backend owns authentication, authorization, business rules**
3. **PostgreSQL as durable source of truth**
4. **Redis for ephemeral state only** (not for durable chat history)
5. **File bytes in private object storage, metadata in PostgreSQL**
6. **LiveKit for WebRTC media (not through FastAPI request handlers)**
7. **Authorization enforced on backend for every protected resource**
