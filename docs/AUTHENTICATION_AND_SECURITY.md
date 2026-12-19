# harvik_space – Authentication and Security

This document covers the authentication and security implementation in harvik_space Phase 2.

## Authentication Architecture

### Overview

The authentication system uses JWT (JSON Web Tokens) with HS256 signing algorithm. Passwords are hashed using Argon2id via the `argon2-cffi` library.

### Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend (React)
    participant B as Backend (FastAPI)
    participant DB as PostgreSQL

    U->>F: Enter email and password
    F->>B: POST /token (form data: username=email, password)
    B->>DB: Query user by email
    DB-->>B: User record with hashed_password
    B->>B: Verify password with Argon2id
    B->>B: Check is_active flag
    B->>B: Generate JWT (HS256, 15-min expiry, sub=user_id)
    B-->>F: {access_token, token_type: "bearer"}
    F->>F: Store token in localStorage
    F->>F: Set axios default Authorization header
    F->>F: Redirect to /dashboard

    Note over F,B: Subsequent requests include Bearer token
    F->>B: GET /api/user/profile (Authorization: Bearer <token>)
    B->>B: Decode and verify JWT signature
    B->>B: Extract user_id from "sub" claim
    B->>DB: Query user by ID
    DB-->>B: User record
    B-->>F: User profile data
```

### Login Endpoint

**Endpoint**: `POST /token`

**Request**: OAuth2 form data (`username` = email, `password`)

**Response**: `{"access_token": "<jwt>", "token_type": "bearer"}`

**Implementation** (`backend/app/auth.py`):
- Uses `OAuth2PasswordForm` for form data parsing
- Calls `authenticate_user_credentials()` to validate credentials
- Creates JWT with `sub` = user ID as string
- Token expiration: 15 minutes (configurable)
- Generic error message: "Incorrect email or password" (does not reveal if email exists)

### Password Hashing

**Algorithm**: Argon2id via `argon2-cffi` library

**Implementation** (`backend/app/database.py`):
```python
def set_password(self, password: str) -> None:
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    self.hashed_password = hasher.hash(password)

def verify_password(self, password: str) -> bool:
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    try:
        return hasher.verify(self.hashed_password, password)
    except Exception:
        return False
```

**Security properties**:
- Argon2id is memory-hard, resistant to GPU/ASIC attacks
- Passwords are never stored in plaintext
- Passwords are never logged
- Password verification raises `VerifyMismatchError` on mismatch (not a boolean return)

### JWT Token Management

**Token Creation** (`backend/app/auth.py`):
```python
def create_access_token(data: dict, expires_delta: Optional[int] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = time.time() + expires_delta
    else:
        expire = time.time() + settings.access_token_expire_minutes * 60
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return encoded_jwt
```

**Token Verification** (`backend/app/auth.py`):
```python
def verify_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        return payload
    except JWTError:
        return None
```

**Token Claims**:
- `sub`: User ID as string
- `exp`: Expiration timestamp (Unix time)

**Token Expiration**:
- Default: 15 minutes
- Configurable via `ACCESS_TOKEN_EXPIRE_MINUTES` environment variable

**Token Storage**:
- Frontend stores token in `localStorage` (see `LoginPage.tsx` line 27)
- Token is sent in `Authorization: Bearer <token>` header on each request

### Authentication Dependencies

**`get_current_user`** (`backend/app/auth.py`):
- Extracts token from `Authorization: Bearer <token>` header via `OAuth2PasswordBearer`
- Decodes and verifies JWT signature
- Extracts `sub` claim (user ID)
- Queries database for user by ID
- Returns `User` object or raises 401

**`get_current_active_user`** (`backend/app/auth.py`):
- Wraps `get_current_user`
- Checks `user.is_active` flag
- Raises 403 "Inactive user" if inactive

**`get_current_admin_user`** (`backend/app/auth.py`):
- Wraps `get_current_active_user`
- Checks `user.role == "ADMIN"`
- Raises 403 "Admin access required" if not admin

---

## Authorization

### Role Model

Two roles are defined:
- **ADMIN** – Full access to all endpoints including user management
- **EMPLOYEE** – Limited access to own profile and public endpoints

### Role Enforcement

| Endpoint | Method | Required Role |
|----------|--------|--------------|
| `/` | GET | None (public) |
| `/health/` | GET | None (public) |
| `/health/db` | GET | None (public) |
| `/health/redis` | GET | None (public) |
| `/api/v1/test` | GET | None (public) |
| `/token` | POST | None (public) |
| `/logout` | POST | None (public) |
| `/api/user/profile` | GET | Any authenticated |
| `/api/user/profile` | PUT | Any authenticated (own profile only) |
| `/api/user/change-password` | PUT | Any authenticated (own password only) |
| `/api/users` | GET | ADMIN only |
| `/api/users` | POST | ADMIN only |
| `/api/users/{user_id}` | GET | Owner or ADMIN |
| `/api/users/{user_id}/active` | PATCH | ADMIN only |
| `/api/users/{user_id}/role` | PUT | ADMIN only |

### Authorization Checks

1. **Authentication**: All protected endpoints require a valid JWT token
2. **Active status**: Inactive users cannot authenticate or access protected endpoints
3. **Role-based**: ADMIN-only endpoints check `current_user.role == "ADMIN"`
4. **Resource ownership**: Employees can only view/update their own profile (`current_user.id == user_id`)
5. **Admin creation**: Only ADMIN users can create accounts with `role="ADMIN"`
6. **Last admin protection**: Cannot demote the last active administrator

---

## Security Analysis

### Password Security

| Check | Status | Details |
|-------|--------|---------|
| Hashing algorithm | PASS | Argon2id (memory-hard, modern standard) |
| Plaintext storage | PASS | Passwords never stored in plaintext |
| Password in logs | PASS | Passwords never logged |
| Password in API responses | PASS | `hashed_password` excluded from `UserResponse` schema |
| Password update | PASS | Current password verification required before change |
| Password validation | PARTIAL | Minimum 8 characters on creation, no complexity requirements |

### JWT Security

| Check | Status | Details |
|-------|--------|---------|
| Signing algorithm | PASS | HS256 |
| Secret key management | PARTIAL | Default "change-me-secret-key" must be changed via `SECRET_KEY` env var |
| Token expiration | PASS | 15 minutes (configurable) |
| Signature verification | PASS | `jwt.decode` verifies signature |
| Tampered token rejection | PASS | `JWTError` caught, returns 401 |
| Expired token rejection | PASS | `exp` claim enforced by python-jose |
| Issuer/audience validation | NOT IMPLEMENTED | Not configured |
| Token storage | SECURITY RISK | `localStorage` accessible to JavaScript (XSS vulnerable) |
| Secret rotation | NOT IMPLEMENTED | No mechanism documented |

### Logout and Session Management

| Check | Status | Details |
|-------|--------|---------|
| Logout endpoint | PASS | `POST /logout` returns success message |
| Frontend logout | NOT IMPLEMENTED | No logout button/function in frontend components |
| Token invalidation | NOT IMPLEMENTED | JWT is stateless; no server-side revocation |
| Token reuse after logout | SECURITY GAP | Token remains valid until expiration (15 min) |
| Inactive user rejection | PASS | `authenticate_user_credentials` checks `is_active` |
| Role change enforcement | PASS | Backend enforces role checks on every request |

### CORS Configuration

**Implementation** (`backend/app/main.py`):
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,  # ["http://localhost:3000", "http://127.0.0.1:3000"]
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)
```

**Status**: PASS – Origins are restricted to localhost, not wildcard `*`

### Error Handling

**Implementation** (`backend/app/main.py`):
```python
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    logger.warning(
        "HTTP exception raised",
        status_code=exc.status_code,
        detail=exc.detail,
        path=request.url.path,
    )
    return {
        "error": exc.detail,
        "status_code": exc.status_code,
        "path": str(request.url),
    }
```

**Status**: PASS – Generic error messages, no stack traces exposed, no sensitive data in responses

### Structured Logging

**Implementation** (`backend/app/main.py`):
```python
structlog.configure(
    processors=[
        structlog.processors.JSONRenderer()
    ]
)
```

**Status**: PASS – JSON-formatted structured logging

### Rate Limiting

**Status**: NOT IMPLEMENTED – AGENTS.md Section 6 requires rate limiting on login, token issuance, invitations, uploads, and other abuse-sensitive endpoints. No rate limiting is currently implemented.

### Secret Management

| Check | Status | Details |
|-------|--------|---------|
| `.env` gitignored | PASS | Line 24 in `.gitignore` |
| `.env.example` placeholders | PASS | `change_me_in_production`, `harvik_space` placeholders |
| No hardcoded secrets | PARTIAL | `SECRET_KEY` default "change-me-secret-key" in `config.py` |
| Frontend env vars public only | PASS | `VITE_API_URL`, `VITE_WS_URL` only (no database credentials) |
| Production secrets | NOT IMPLEMENTED | No deployment secret management configured |

### Known Security Limitations

1. **Token storage in localStorage**: Vulnerable to XSS attacks. Any XSS vulnerability in the frontend could steal tokens.
   - **Recommendation**: Migrate to HttpOnly, Secure, SameSite=Strict cookies with CSRF protection

2. **No server-side token revocation**: JWT tokens are stateless. After logout, a stolen token remains valid until expiration (15 minutes).
   - **Recommendation**: Implement token blacklist or use short-lived tokens with refresh tokens

3. **Weak default SECRET_KEY**: The default value "change-me-secret-key" must be changed in production via the `SECRET_KEY` environment variable.

4. **No rate limiting**: Login endpoint is vulnerable to brute-force attacks.
   - **Recommendation**: Implement rate limiting on `/token` endpoint

5. **No HTTPS enforcement**: Configuration does not enforce HTTPS/WSS (required in deployed environments per AGENTS.md Section 6)

6. **No CSRF protection**: Not needed for localStorage approach, but would be required if migrating to cookie-based auth

7. **No password complexity requirements**: Only minimum length (8 characters) is enforced on creation

---

## Authentication State (Frontend)

**Redux Store** (`frontend/src/redux/authSlice.ts`):
```typescript
interface AuthState {
  isAuthenticated: boolean
  token: string | null
  user: {
    id: number
    fullName: string
    email: string
    role: string
  } | null
}
```

**Token Persistence**:
- Token stored in `localStorage` under key `"access_token"`
- Token retrieved in `LoginPage.tsx`, `ProfilePage.tsx`, `UserManagementPage.tsx`, `SettingsPage.tsx`
- Axios default header set in `App.tsx` when token exists

**Token Synchronization**:
- Redux `authSlice` tracks `isAuthenticated`, `token`, `user`
- `login` action sets all three fields
- `logout` action clears all three fields
- Note: Redux state and localStorage are not perfectly synchronized (login action doesn't write to localStorage; LoginPage writes directly to localStorage)
