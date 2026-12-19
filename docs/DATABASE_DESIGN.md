# harvik_space – Database Design

## Database Technology

| Component | Technology | Version | Deployment |
|-----------|-----------|---------|------------|
| Primary Database | PostgreSQL | 15 (Docker: `postgres:15-alpine`) | Docker container |
| ORM | SQLAlchemy | 2.0.29 | Python backend |
| Migrations | Alembic | 1.13.0 | Python backend |
| Cache | Redis | 7 (Docker: `redis:7-alpine`) | Docker container |

## Database Schema

The current database contains two tables: `users` and `roles`.

### Table: users

| Column | Type | Constraints | Default | Description |
|--------|------|-------------|---------|-------------|
| id | INTEGER | PRIMARY KEY, INDEX | AUTOINCREMENT | Unique user identifier |
| full_name | VARCHAR(100) | NOT NULL | | User's full name |
| email | VARCHAR(254) | UNIQUE, NOT NULL, INDEX | | User's email address (unique constraint) |
| hashed_password | VARCHAR(255) | NOT NULL | | Argon2id password hash |
| role | VARCHAR(20) | NOT NULL | 'EMPLOYEE' | User role (ADMIN or EMPLOYEE) |
| is_active | BOOLEAN | NOT NULL | True | Whether account is active |
| created_at | DATETIME (timezone) | NOT NULL | CURRENT_TIMESTAMP | Record creation timestamp |
| updated_at | DATETIME (timezone) | NOT NULL | CURRENT_TIMESTAMP, on update | Last update timestamp |

**Indexes**:
- `ix_users_id` – Primary key index on `id`
- `ix_users_email` – Unique index on `email`

### Table: roles

| Column | Type | Constraints | Default | Description |
|--------|------|-------------|---------|-------------|
| id | INTEGER | PRIMARY KEY, INDEX | AUTOINCREMENT | Unique role identifier |
| name | VARCHAR(20) | UNIQUE, NOT NULL, INDEX | | Role name (ADMIN, EMPLOYEE) |
| description | VARCHAR(100) | NULLABLE | | Human-readable role description |
| created_at | DATETIME (timezone) | NOT NULL | CURRENT_TIMESTAMP | Record creation timestamp |
| updated_at | DATETIME (timezone) | NOT NULL | CURRENT_TIMESTAMP, on update | Last update timestamp |

**Indexes**:
- `ix_roles_id` – Primary key index on `id`
- `ix_roles_name` – Unique index on `name`

## Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ roles : has
    users {
        int id PK
        varchar full_name "100" UK
        varchar email "254" UK
        varchar hashed_password "255"
        varchar role "20"
        boolean is_active
        datetime created_at
        datetime updated_at
    }
    roles {
        int id PK
        varchar name "20" UK
        varchar description "100"
        datetime created_at
        datetime updated_at
    }
```

**Note**: The `role` column in the `users` table stores the role name as a string (e.g., "ADMIN", "EMPLOYEE") rather than a foreign key to the `roles` table. The `roles` table exists but is not enforced via foreign key constraint.

## SQLAlchemy Models

### User Model

Defined in `backend/app/database.py`:

```python
class User(TimestampMixin, Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(254), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="EMPLOYEE")
    is_active = Column(Boolean, nullable=False, default=True)
    
    def verify_password(self, password: str) -> bool:
        """Verify a password against the hashed password."""
        from argon2 import PasswordHasher
        hasher = PasswordHasher()
        try:
            return hasher.verify(self.hashed_password, password)
        except Exception:
            return False
    
    def set_password(self, password: str) -> None:
        """Hash and set the password."""
        from argon2 import PasswordHasher
        hasher = PasswordHasher()
        self.hashed_password = hasher.hash(password)
```

### Role Model

Defined in `backend/app/database.py`:

```python
class Role(TimestampMixin, Base):
    __tablename__ = "roles"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(20), unique=True, nullable=False, index=True)
    description = Column(String(100), nullable=True)
    
    @staticmethod
    def admin() -> "Role":
        return Role(id=1, name="ADMIN", description="Administrator with full access")
    
    @staticmethod
    def employee() -> "Role":
        return Role(id=2, name="EMPLOYEE", description="Regular employee")
```

### TimestampMixin

Defined in `backend/app/database.py`:

```python
class TimestampMixin:
    created_at = Column(DateTime(timezone=True), server_default=sa_func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=sa_func.now(), onupdate=sa_func.now(), nullable=False
    )
```

## Alembic Migrations

### Migration Framework

- **Configuration file**: `backend/alembic.ini`
- **Environment script**: `backend/alembic/env.py`
- **Migration template**: `backend/alembic/script.py.mako`
- **Version directory**: `backend/alembic/versions/` (EMPTY – no migration files generated)

### Migration Template Content

The `script.py.mako` template contains the `upgrade()` and `downgrade()` functions that create and drop the `users` and `roles` tables:

```python
def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.String(length=100), nullable=False),
        sa.Column("email", sa.String(length=254), unique=True, nullable=False, index=True),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="EMPLOYEE"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="True"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "roles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=20), unique=True, nullable=False, index=True),
        sa.Column("description", sa.String(length=100), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )

def downgrade() -> None:
    op.drop_table("roles")
    op.drop_table("users")
```

### Migration Commands

| Command | Purpose | Status |
|---------|---------|--------|
| `alembic revision --autogenerate -m "message"` | Generate a new migration from model changes | Not executed (no version files) |
| `alembic upgrade head` | Apply all pending migrations | Cannot run (PostgreSQL not running) |
| `alembic downgrade base` | Revert all migrations | Cannot run (PostgreSQL not running) |
| `alembic current` | Show current migration version | Cannot run |
| `alembic history` | Show migration history | Cannot run |

### Database Connection

The database URL is configured via Pydantic settings:

```python
# backend/app/config.py
postgres_dsn: str = Field(
    default="postgresql://harvik_user:change_me@postgres:5432/harvik_space",
    alias="POSTGRES_DSN",
)
```

The SQLAlchemy engine is created in `backend/app/database.py`:

```python
engine = create_engine(
    get_database_url(),
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    echo=False,
)
```

Session factory:

```python
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
```

Dependency for FastAPI:

```python
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

## Database Constraints

| Constraint | Table | Column(s) | Purpose |
|------------|-------|-----------|---------|
| PRIMARY KEY | users | id | Unique user identification |
| UNIQUE | users | email | Prevent duplicate email addresses |
| INDEX | users | email | Fast email lookups |
| INDEX | users | id | Fast ID lookups (primary key) |
| NOT NULL | users | full_name, email, hashed_password, role, is_active, created_at, updated_at | Required fields |
| DEFAULT | users | role = 'EMPLOYEE' | Default role for new users |
| DEFAULT | users | is_active = True | New accounts active by default |
| PRIMARY KEY | roles | id | Unique role identification |
| UNIQUE | roles | name | Prevent duplicate role names |
| INDEX | roles | name | Fast role lookups |
| INDEX | roles | id | Fast ID lookups (primary key) |

## Data Types

| Column | SQLAlchemy Type | PostgreSQL Type | Notes |
|--------|----------------|-----------------|-------|
| id | Integer | INTEGER | Auto-incrementing |
| full_name | String(100) | VARCHAR(100) | Max 100 characters |
| email | String(254) | VARCHAR(254) | Max 254 characters (email standard) |
| hashed_password | String(255) | VARCHAR(255) | Argon2id hash length |
| role | String(20) | VARCHAR(20) | ADMIN or EMPLOYEE |
| is_active | Boolean | BOOLEAN | True/False |
| created_at | DateTime(timezone=True) | TIMESTAMP WITH TIME ZONE | Server default |
| updated_at | DateTime(timezone=True) | TIMESTAMP WITH TIME ZONE | Server default, on update |

## Known Limitations

1. **No migration version files**: The `alembic/versions/` directory is empty. `alembic upgrade head` will not create any tables.
2. **No foreign key relationship**: The `users.role` column stores a string but has no foreign key constraint to `roles.name`.
3. **No indexes beyond primary keys and unique constraints**: No additional indexes for query performance.
4. **PostgreSQL not running**: Cannot verify actual table creation or data persistence.
5. **Redis persistence disabled**: Redis is configured with `--save "" --append-only no`, meaning no data persistence.