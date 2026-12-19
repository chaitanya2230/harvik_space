# harvik_space – API Reference

This document lists all implemented API endpoints extracted from the actual source code. All endpoints are registered on the FastAPI application.

## Base URL

- Development: `http://localhost:8000`
- Docker: `http://backend:8000` (internal service name)

## Authentication

Authentication uses JWT Bearer tokens. The token is obtained via `POST /token` and included in the `Authorization: Bearer <token>` header for protected endpoints.

## API Endpoints Summary

| Method | Endpoint | Purpose | Authentication | Authorization |
|--------|----------|---------|---------------|---------------|
| GET | `/` | Root application info | No | Public |
| GET | `/health/` | Basic health check | No | Public |
| GET | `/health/db` | Database connectivity check | No | Public |
| GET | `/health/redis` | Redis connectivity check | No | Public |
| GET | `/api/v1/test` | Test API endpoint | No | Public |
| POST | `/token` | Login, get JWT access token | No | Public |
| POST | `/logout` | Logout (client-side token removal) | No | Public |
| GET | `/api/user/profile` | Get current user profile | Yes (JWT) | Any authenticated |
| PUT | `/api/user/profile` | Update current user profile | Yes (JWT) | Any authenticated |
| PUT | `/api/user/change-password` | Change current user password | Yes (JWT) | Any authenticated |
| GET | `/api/users` | List all users | Yes (JWT) | ADMIN only |
| POST | `/api/users` | Create new user | Yes (JWT) | ADMIN only |
| GET | `/api/users/{user_id}` | Get user by ID | Yes (JWT) | Owner or ADMIN |
| PATCH | `/api/users/{user_id}/active` | Activate/deactivate user | Yes (JWT) | ADMIN only |
| PUT | `/api/users/{user_id}/role` | Update user role | Yes (JWT) | ADMIN only |

## Detailed Endpoint Reference

### GET /

**Root Endpoint**

Returns basic application information.

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "app": "harvik_space",
  "version": "0.1.0",
  "docs": "/docs"
}
```

---

### GET /health/

**Basic Health Check**

Verifies the API is running.

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "status": "ok",
  "service": "harvik_space"
}
```

---

### GET /health/db

**Database Connectivity Check**

Verifies PostgreSQL connectivity by executing `SELECT 1`.

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "status": "healthy",
  "database": "postgresql"
}
```

**Response** (503 Service Unavailable):
```json
{
  "error": "Database unavailable",
  "status_code": 503,
  "path": "/health/db"
}
```

---

### GET /health/redis

**Redis Connectivity Check**

Verifies Redis connectivity by executing `PING`.

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "status": "healthy",
  "cache": "redis"
}
```

**Response** (503 Service Unavailable):
```json
{
  "error": "Redis unavailable",
  "status_code": 503,
  "path": "/health/redis"
}
```

---

### GET /api/v1/test

**Test API Endpoint**

Simple test endpoint under the `/api/v1` path prefix.

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "message": "API v1 is working",
  "version": "0.1.0"
}
```

---

### POST /token

**Login Endpoint**

Authenticates a user with email and password, returns a JWT access token.

**Authentication**: None (public endpoint)

**Request Body** (form data):
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| username | string | Yes | User's email address |
| password | string | Yes | User's password |

**Response** (200 OK):
```json
{
  "access_token": "eyJhbG...",
  "token_type": "bearer"
}
```

**Response** (401 Unauthorized):
```json
{
  "detail": "Incorrect email or password"
}
```

**Headers**: `WWW-Authenticate: Bearer`

**Notes**:
- Uses OAuth2PasswordBearer form data format
- Generic error message (does not reveal whether email exists)
- Token expires in 15 minutes (configurable via `ACCESS_TOKEN_EXPIRE_MINUTES`)
- Token signed with HS256 algorithm using `SECRET_KEY`

---

### POST /logout

**Logout Endpoint**

Invalidates the current session. Since JWT tokens are stateless, logout is handled client-side by removing the token from storage.

**Authentication**: None (public endpoint)

**Request**: No parameters, no body

**Response** (200 OK):
```json
{
  "message": "Successfully logged out"
}
```

**Important**: The JWT token remains valid until its expiration (15 minutes) even after calling this endpoint. There is no server-side token revocation.

---

### GET /api/user/profile

**Get Current User Profile**

Returns the profile information of the currently authenticated user.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: Any authenticated user

**Request Headers**:
```
Authorization: Bearer <access_token>
```

**Response** (200 OK):
```json
{
  "id": 1,
  "full_name": "Test Employee",
  "email": "employee@test.com",
  "role": "EMPLOYEE",
  "is_active": true,
  "created_at": "2026-12-19T09:28:38.846000",
  "updated_at": "2026-12-19T09:28:38.846000"
}
```

**Response** (401 Unauthorized):
```json
{
  "detail": "Could not validate credentials"
}
```

**Response** (403 Forbidden):
```json
{
  "detail": "Inactive user"
}
```

---

### PUT /api/user/profile

**Update Current User Profile**

Updates the authenticated user's profile information.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: Any authenticated user (can only update their own profile)

**Request Headers**:
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| full_name | string | Yes | User's full name (1-100 characters) |

**Response** (200 OK):
```json
{
  "id": 1,
  "full_name": "Updated Name",
  "email": "employee@test.com",
  "role": "EMPLOYEE",
  "is_active": true,
  "created_at": "...",
  "updated_at": "..."
}
```

**Response** (400 Bad Request): Validation error

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden): Inactive user

---

### PUT /api/user/change-password

**Change Password**

Changes the authenticated user's password after verifying the current password.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: Any authenticated user

**Request Headers**:
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| current_password | string | Yes | Current password (min 1 char) |
| new_password | string | Yes | New password (8-128 characters) |

**Response** (200 OK):
```json
{
  "message": "Password changed successfully"
}
```

**Response** (400 Bad Request):
```json
{
  "detail": "Current password is incorrect"
}
```

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden): Inactive user

---

### GET /api/users

**List All Users**

Returns a paginated list of all users in the system.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: ADMIN only

**Request Headers**:
```
Authorization: Bearer <access_token>
```

**Query Parameters**:
| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| skip | integer | No | 0 | Number of records to skip |
| limit | integer | No | 100 | Maximum records to return |

**Response** (200 OK):
```json
[
  {
    "id": 1,
    "full_name": "Test Admin",
    "email": "admin@test.com",
    "role": "ADMIN",
    "is_active": true,
    "created_at": "...",
    "updated_at": "..."
  },
  {
    "id": 2,
    "full_name": "Test Employee",
    "email": "employee@test.com",
    "role": "EMPLOYEE",
    "is_active": true,
    "created_at": "...",
    "updated_at": "..."
  }
]
```

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden): `"Admin access required"`

---

### POST /api/users

**Create New User**

Creates a new user account with the specified details.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: ADMIN only

**Request Headers**:
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| full_name | string | Yes | User's full name (1-100 characters) |
| email | string (email) | Yes | User's email address (unique) |
| password | string | Yes | User's password (8-128 characters) |
| role | string | No | "ADMIN" or "EMPLOYEE" (default: "EMPLOYEE") |

**Response** (201 Created):
```json
{
  "id": 3,
  "full_name": "New User",
  "email": "newuser@test.com",
  "role": "EMPLOYEE",
  "is_active": true,
  "created_at": "...",
  "updated_at": "..."
}
```

**Response** (400 Bad Request):
```json
{
  "detail": "Email already registered"
}
```

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden):
- `"Admin access required"` – non-admin user
- `"Only admins can create administrator accounts"` – non-admin trying to create ADMIN

**Response** (422 Unprocessable Entity): Validation error

---

### GET /api/users/{user_id}

**Get User by ID**

Returns information about a specific user.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: Users can view their own profile; ADMIN can view any user

**Request Headers**:
```
Authorization: Bearer <access_token>
```

**Path Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| user_id | integer | Yes | User ID |

**Response** (200 OK):
```json
{
  "id": 2,
  "full_name": "Test Employee",
  "email": "employee@test.com",
  "role": "EMPLOYEE",
  "is_active": true,
  "created_at": "...",
  "updated_at": "..."
}
```

**Response** (403 Forbidden): `"Not authorized to view this user"` – employee trying to view another user's profile

**Response** (404 Not Found):
```json
{
  "detail": "User not found"
}
```

**Response** (401 Unauthorized): Missing or invalid token

---

### PATCH /api/users/{user_id}/active

**Activate/Deactivate User Account**

Activates or deactivates a user account.

**Authentication**: Yes (JWT Bearer token)

**Authorization**: ADMIN only

**Request Headers**:
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Path Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| user_id | integer | Yes | User ID |

**Query Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| is_active | boolean | Yes | True to activate, False to deactivate |

**Response** (200 OK):
```json
{
  "id": 2,
  "full_name": "Test Employee",
  "email": "employee@test.com",
  "role": "EMPLOYEE",
  "is_active": false,
  "created_at": "...",
  "updated_at": "..."
}
```

**Response** (404 Not Found):
```json
{
  "detail": "User not found"
}
```

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden): `"Admin access required"`

---

### PUT /api/users/{user_id}/role

**Update User Role**

Updates a user's role (ADMIN or EMPLOYEE).

**Authentication**: Yes (JWT Bearer token)

**Authorization**: ADMIN only

**Request Headers**:
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Path Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| user_id | integer | Yes | User ID |

**Request Body**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| role | string | Yes | "ADMIN" or "EMPLOYEE" |

**Response** (200 OK):
```json
{
  "id": 2,
  "full_name": "Test Employee",
  "email": "employee@test.com",
  "role": "ADMIN",
  "is_active": true,
  "created_at": "...",
  "updated_at": "..."
}
```

**Response** (400 Bad Request):
```json
{
  "detail": "Cannot demote the last active administrator"
}
```

**Response** (404 Not Found):
```json
{
  "detail": "User not found"
}
```

**Response** (401 Unauthorized): Missing or invalid token

**Response** (403 Forbidden): `"Admin access required"`

---

## Pydantic Schemas

All request/response validation is handled by Pydantic schemas defined in `backend/app/schemas.py`:

### UserBase
```python
class UserBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    role: str = Field(default="EMPLOYEE", pattern="^(ADMIN|EMPLOYEE)$")
    is_active: bool = True
```

### UserCreate
```python
class UserCreate(UserBase):
    password: str = Field(..., min_length=8, max_length=128)
```

### UserUpdate
```python
class UserUpdate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)
```

### UserPasswordChange
```python
class UserPasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
```

### UserRoleUpdate
```python
class UserRoleUpdate(BaseModel):
    role: str = Field(..., pattern="^(ADMIN|EMPLOYEE)$")
```

### UserResponse
```python
class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    class Config:
        from_attributes = True
```

### TokenResponse
```python
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
```

### MessageResponse
```python
class MessageResponse(BaseModel):
    message: str
```

## Error Response Format

All HTTP exceptions return a consistent error format:

```json
{
  "error": "Error message string",
  "status_code": 401,
  "path": "/api/users"
}
```

HTTP status codes used:
- **200 OK** – Successful request
- **201 Created** – Resource created successfully
- **400 Bad Request** – Validation error or business logic error
- **401 Unauthorized** – Missing or invalid authentication
- **403 Forbidden** – Insufficient permissions
- **404 Not Found** – Resource not found
- **422 Unprocessable Entity** – Request validation error
- **503 Service Unavailable** – Database or Redis unavailable

## Not Implemented Endpoints

The following endpoints are referenced in the frontend code but do NOT exist in the backend:

| Method | Endpoint | Frontend Reference | Status |
|--------|----------|-------------------|--------|
| DELETE | `/api/users/{user_id}` | `UserManagementPage.tsx` line 47 | NOT IMPLEMENTED |
| POST | `/api/register` | `LoginPage.tsx` line 75 (href only) | NOT IMPLEMENTED |

The frontend `UserManagementPage.tsx` has a Delete button that calls `DELETE /api/users/${userId}`, but this route is not registered in the backend. The delete functionality should be considered **not implemented**.