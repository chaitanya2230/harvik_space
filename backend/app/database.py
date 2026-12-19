"""Database configuration using SQLAlchemy."""

from sqlalchemy import create_engine, Column, Integer, String, DateTime, Boolean
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.sql import func as sa_func

from app.config import get_database_url

# Create engine with appropriate settings
engine = create_engine(
    get_database_url(),
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    echo=False,
)

# Session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for SQLAlchemy models
Base = declarative_base()


# Mixin for created_at and updated_at columns
class TimestampMixin:
    created_at = Column(DateTime(timezone=True), server_default=sa_func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=sa_func.now(), onupdate=sa_func.now(), nullable=False
    )


# Role enum
ROLE_ADMIN = "ADMIN"
ROLE_EMPLOYEE = "EMPLOYEE"

ROLE_CHOICES = [ROLE_ADMIN, ROLE_EMPLOYEE]


# User model
class User(TimestampMixin, Base):
    """User model for authentication and authorization."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(254), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default=ROLE_EMPLOYEE)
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


# Role model
class Role(TimestampMixin, Base):
    """Role model for authorization."""

    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(20), unique=True, nullable=False, index=True)
    description = Column(String(100), nullable=True)

    # Predefined role instances
    @staticmethod
    def admin() -> "Role":
        return Role(id=1, name=ROLE_ADMIN, description="Administrator with full access")

    @staticmethod
    def employee() -> "Role":
        return Role(id=2, name=ROLE_EMPLOYEE, description="Regular employee")


# Dependency to get DB session per request
def get_db():
    """Yield a database session for dependency injection."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()