# MODULE_AND_COMPONENT_REFERENCE.md

---

## 1. Backend Module Map

| Module | Key Files & Symbols | Responsibilities |
|---|---|---|
| **Config & Startup** | `backend/app/config.py` (`Settings`, `validate_production_secrets`), `backend/app/main.py` (`lifespan`, `security_headers_middleware`) | Loads `.env`, constructs `postgres_dsn`, blocks startup in `staging`/`production` with weak/placeholder secrets, warms DB/Redis, runs `redis_pubsub_listener`, attaches HTTP security headers, gates `/docs` on `DEBUG`. |
| **Auth & Profile** | `backend/app/auth.py` (`create_access_token`, `get_current_user`, `get_current_active_user`, `get_current_admin_user`, `include_auth_routes`), `services/user_service.py` | Argon2id password verification, `PyJWT` HS256 tokens (`sub`, `exp`, `iat`, `jti`), login rate limiting (`429`), Redis token revocation on logout & password change, self-profile update, audit logging. |
| **Users & Admin** | `routes/users.py`, `routes/audit.py` (`get_admin_stats`, `list_audit_logs`), `services/audit_service.py` | Admin user provisioning/activation/role/deletion (`ADMIN` guard + last-admin & self-delete protection), active employee directory (`LIKE` wildcard-escaped), platform stats + Postgres/Redis/LiveKit health, security audit trail. |
| **Meetings & LiveKit** | `routes/meetings.py`, `services/meeting_service.py`, `app/livekit.py` (`generate_livekit_token`, `check_livekit_health`, `delete_livekit_room`, `mute_livekit_participant_audio`, `remove_livekit_participant`) | Instant/tz-aware meetings, unique `harvik_meeting_<id>` rooms, creator/participant authorization, short-lived room-scoped LiveKit tokens (`ttl=3600s`, `roomAdmin=is_host`), join/leave/end lifecycle, host mute/kick RPCs with 3s timeouts. |
| **Invitations** | `routes/invitations.py`, `services/invitation_service.py` | Invites active colleagues, prevents duplicate pending invites & non-participant inviting, returns enriched `inviter`/`meeting` summaries, accept auto-adds `MeetingParticipant` + creates notification. |
| **Team Chat & WS** | `routes/conversations.py`, `routes/messages.py` (`_broadcast_chat_event`), `services/conversation_service.py`, `services/message_service.py`, `app/websocket.py` (`ConnectionManager`) | 1:1 deduplicated & group chats, member-only read/send, edit/soft-delete (sender only), unread counters, `/ws/chat` membership-checked subscriptions, Redis Pub/Sub cross-worker fan-out. |
| **File Sharing** | `routes/files.py`, `services/file_service.py` (`sanitize_filename`, `_verify_magic_bytes`, `validate_file`), `app/storage.py` (`LocalStorageAdapter`, `S3StorageAdapter`) | Extension allowlist, 25 MB limit, magic-byte signature verification + PE/ELF/Mach-O/shebang executable blocking, path traversal stripping, non-blocking `asyncio.to_thread` disk I/O, private Bearer downloads (`X-Content-Type-Options: nosniff`). |
| **Notifications** | `routes/notifications.py`, `services/notification_service.py` | Auto-creates notifications on invites, meeting updates/cancellations, and chat messages; sync->async WebSocket dispatch via `manager.dispatch_from_sync`; read / read-all / unread count. |

---

## 2. Frontend Component & Page Map

| Route / Component | File | Key Behavior |
|---|---|---|
| `/login` | `pages/LoginPage.tsx` | Form-urlencoded `POST /token`, fetches `/api/user/profile`, stores JWT in `authSlice` + `localStorage`. |
| Shell & Nav | `App.tsx`, `Header.tsx`, `Sidebar.tsx`, `NotificationBadge.tsx` | `ProtectedRoute`/`AdminRoute`/`PublicRoute`, 401 auto-logout interceptor, mobile nav drawer, instant `harvik:notifications-updated` badge sync. |
| `/dashboard` | `pages/DashboardPage.tsx` | Summarizes active/scheduled meetings, conversations, pending invitations, unread notifications, quick actions. |
| `/meetings` | `pages/MeetingsPage.tsx` | Create/schedule meetings (tz-aware), filter by status, invite colleagues, cancel/end via accessible `<ConfirmDialog>`. |
| `/meetings/:id/lobby` | `pages/MeetingLobbyPage.tsx` | Authorizes access (`POST /api/meetings/token`), previews camera/mic, device selectors, stops preview stream before entering room. |
| `/meetings/:id` | `pages/MeetingRoomPage.tsx`, `VideoGrid.tsx`, `ParticipantList.tsx` | LiveKit `Room` (`adaptiveStream`, `dynacast`, `simulcast`), 9-tile paginated Gallery & Speaker views, screen share, DataChannel chat/reactions, host mute/kick, disconnect recovery banner (`Rejoin` / `Back to Meetings`). |
| `/chat` | `pages/ChatPage.tsx`, `ConversationList.tsx`, `MessageThread.tsx`, `MessageInput.tsx`, `FileUpload.tsx` | Real-time `/ws/chat` auto-reconnect, 1:1/group modal with colleague search, edit/delete messages, slide-over Shared Files drawer on mobile/tablet, Bearer blob downloads. |
| `/invitations`, `/notifications`, `/profile`, `/settings` | `pages/InvitationsPage.tsx`, `NotificationsPage.tsx`, `ProfilePage.tsx`, `SettingsPage.tsx` | Accept/decline/join invites, mark-read/mark-all notifications, edit display name, change password (triggers re-login). |
| `/admin`, `/user-management` | `pages/AdminDashboardPage.tsx`, `UserManagementPage.tsx` | Admin metrics + Postgres/Redis/LiveKit health cards + audit log table; user create/promote/demote/activate/deactivate/delete (`ConfirmDialog`). |

---

## 3. How to Extend the Platform Safely (Developer Playbook)

1. **Add a New Backend Module / Endpoint:**
   - Define SQLAlchemy model in `backend/app/database.py` (with explicit `ForeignKey` & `Index`) and generate an Alembic migration in `backend/alembic/versions/`.
   - Add Pydantic v2 schemas in `backend/app/schemas.py`, business rules in `backend/app/services/<name>_service.py`, and thin router in `backend/app/routes/<name>.py` (`Depends(get_current_active_user)` or `get_current_admin_user`, `Query` pagination bounds). Register router in `backend/app/main.py`.
   - Add unit + negative IDOR/RBAC tests in `backend/tests/`, then run `ruff`, `mypy`, and `pytest`.
2. **Modify Database Schema Safely:**
   - Never run destructive `DROP` migrations without an explicit data-migration plan. Always write reversible `upgrade()` and `downgrade()` functions and test `alembic upgrade head -> downgrade -> upgrade` on a non-production database.
3. **Add a Frontend Page or Route:**
   - Create `frontend/src/pages/<PageName>.tsx` using `@/lib/api` (`apiClient`, `extractApiError`), handle loading/empty/error states, add route in `frontend/src/App.tsx` inside `<ProtectedRoute>` or `<AdminRoute>`, add nav link in `Sidebar.tsx`, add Vitest coverage in `src/__tests__/app.test.tsx`, and run `npm run lint`, `npx tsc --noEmit`, `npm test`, and `npm run build`.
4. **Add a Role / Permission / Notification Type / Storage Backend:**
   - Roles: update `ROLE_CHOICES` in `database.py`, regex pattern in `schemas.py`, and backend dependency guard (`auth.py`).
   - Storage: implement `StorageAdapter` in `storage.py` and configure via `STORAGE_TYPE` env var (`local` or `s3`).
