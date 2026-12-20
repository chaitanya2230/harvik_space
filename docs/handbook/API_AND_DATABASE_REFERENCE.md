# API_AND_DATABASE_REFERENCE.md

---

## 1. REST & WebSocket API Endpoints

All protected endpoints require `Authorization: Bearer <jwt>` unless marked Public. List endpoints validate `skip >= 0` and `limit` (`1..500` or `1..200`).

| Group | Method & Path | Auth / Role | Purpose |
|---|---|---|---|
| **Health & Root** | `GET /`, `GET /health/`, `GET /health/db`, `GET /health/redis`, `GET /api/v1/test` | Public | Metadata (`docs: null` when `DEBUG=false`), API/PG/Redis health (`503` on failure) |
| **Auth & Profile** | `POST /token`, `POST /logout` | Public / Bearer | Form login (`429` rate limit) -> `PyJWT`; logout revokes `jti` in Redis |
| | `GET /api/user/profile`, `PUT /api/user/profile`, `PUT /api/user/change-password` | Active User | Read/update `full_name`; change password revokes prior JWTs |
| **Users & Directory** | `GET /api/users/directory` | Active User | Search active employees (`q`, `skip`, `limit <= 500`, LIKE wildcards escaped) |
| | `GET /api/users`, `POST /api/users`, `PATCH /api/users/{id}/active`, `PUT /api/users/{id}/role`, `DELETE /api/users/{id}` | `ADMIN` | Full user lifecycle + audit log entries + last-admin/self protection (`400`) |
| | `GET /api/users/{id}` | Self or `ADMIN` | View single user (`403` otherwise) |
| **Meetings** | `POST /api/meetings`, `GET /api/meetings`, `GET /api/meetings/{id}`, `PUT /api/meetings/{id}`, `POST /api/meetings/{id}/cancel` | Creator / Participant | Create, list own+participating, view, update (creator), cancel + close LiveKit room |
| | `POST /api/meetings/{id}/join`, `POST /api/meetings/{id}/leave`, `POST /api/meetings/{id}/end` | Participant / Host | Join/leave tracking; host end closes LiveKit room + audits |
| | `GET/POST/DELETE /api/meetings/{id}/participants*`, `POST .../mute` | Participant / Host | Manage meeting membership and host LiveKit audio mute |
| | `POST /api/meetings/token` | Authorized Participant | Rate-limited (`429`), room-scoped `livekit.api.AccessToken` (`ttl=3600s`) |
| **Invitations** | `POST /api/invitations`, `GET /api/invitations`, `GET /api/invitations/meeting/{id}`, `POST /api/invitations/{id}/respond` | Participant / Invitee | Rate-limited invite creation; accept/decline (`accept` adds participant) |
| **Chat & WS** | `POST /api/conversations`, `GET /api/conversations`, `GET /api/conversations/{id}`, `GET /api/conversations/{id}/participants` | Member | 1:1 deduplication & group conversations |
| | `POST /api/messages`, `GET /api/messages/conversation/{id}`, `PUT /api/messages/{id}`, `DELETE /api/messages/{id}`, `POST .../read` | Member / Sender | Persist, list (`limit <= 200`), edit, soft-delete, mark read + WS broadcast |
| | `WS /ws/chat?token=<jwt>` | Authenticated Member | Real-time chat & notification delivery; verifies conversation membership on subscribe |
| **Files** | `POST /api/files/upload`, `GET /api/files`, `GET /api/files/conversation/{id}`, `GET /api/files/meeting/{id}`, `GET /api/files/{id}/download`, `DELETE /api/files/{id}` | Member / Uploader | Rate-limited upload (`25 MB`, magic-byte check); `FileAttachmentResponse` omits internal paths; Bearer download |
| **Notifications** | `GET /api/notifications`, `GET /api/notifications/unread-count`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all` | Owner | User-scoped notification listing and read state |
| **Admin & Audit** | `GET /api/admin/stats`, `GET /api/audit`, `POST /api/audit` | `ADMIN` | Counts + `database_status`, `redis_status`, `livekit_status`; immutable `actor_id` audit trail |

---

## 2. PostgreSQL Schema (`backend/app/database.py`, Migrations `0001..0004`)

12 public relations (`11` domain tables + `alembic_version`) with **16 Foreign Keys**:

1. **`users`** (`id`, `full_name`, `email` unique/indexed, `hashed_password`, `role`, `is_active`, timestamps)
2. **`roles`** (`id`, `name` unique, `description`, timestamps)
3. **`meetings`** (`id`, `title`, `description`, `room_name` unique, `created_by -> users.id`, `scheduled_start`, `scheduled_end`, `timezone_name`, `status` indexed, `is_recording`, timestamps)
4. **`meeting_participants`** (`id`, `meeting_id -> meetings.id`, `user_id -> users.id`, `joined_at`, `left_at`, `is_host`, `UNIQUE(meeting_id, user_id)`)
5. **`conversations`** (`id`, `name`, `is_group`, `created_by -> users.id`, timestamps)
6. **`conversation_participants`** (`id`, `conversation_id -> conversations.id`, `user_id -> users.id`, `unread_count`, `last_read_at`, `UNIQUE(conversation_id, user_id)`)
7. **`messages`** (`id`, `conversation_id -> conversations.id`, `sender_id -> users.id`, `content`, `message_type`, `edited_at`, `is_deleted`, index `ix_messages_conv_created`)
8. **`meeting_invitations`** (`id`, `meeting_id -> meetings.id`, `inviter_id -> users.id`, `invitee_id -> users.id`, `status`, `responded_at`, timestamps)
9. **`notifications`** (`id`, `user_id -> users.id`, `type`, `title`, `content`, `is_read`, `read_at`, `related_entity_type`, `related_entity_id`, index `ix_notifications_user_read_created`)
10. **`file_attachments`** (`id`, `uploader_id -> users.id`, `conversation_id -> conversations.id`, `meeting_id -> meetings.id`, `original_filename`, `stored_filename` unique, `file_path`, `file_size`, `mime_type`)
11. **`audit_logs`** (`id`, `actor_id -> users.id SET NULL`, `action` indexed, `target_type`, `target_id`, `details`, `ip_address`, timestamps)
