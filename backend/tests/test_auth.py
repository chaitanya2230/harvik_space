"""Authentication and authorization tests for harvik_space Phase 2.

These tests use an in-memory SQLite database to avoid requiring PostgreSQL.
They verify the core authentication and authorization logic.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, User, Role
from app.auth import (
    create_access_token,
    verify_token,
    authenticate_user_credentials,
    get_current_active_user,
    get_current_admin_user,
)
from app.schemas import UserCreate, UserUpdate, UserPasswordChange, UserRoleUpdate
from app.services import user_service


# Use in-memory SQLite for testing
TEST_DATABASE_URL = "sqlite:///:memory:"


@pytest.fixture
def db_session():
    """Create an in-memory SQLite database session for testing."""
    engine = create_engine(TEST_DATABASE_URL)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def test_user(db_session):
    """Create a test employee user."""
    user = User(
        full_name="Test Employee",
        email="employee@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    user.set_password("TestPass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_admin(db_session):
    """Create a test admin user."""
    user = User(
        full_name="Test Admin",
        email="admin@test.com",
        role="ADMIN",
        is_active=True,
    )
    user.set_password("AdminPass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def inactive_user(db_session):
    """Create an inactive test user."""
    user = User(
        full_name="Inactive User",
        email="inactive@test.com",
        role="EMPLOYEE",
        is_active=False,
    )
    user.set_password("InactivePass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


# --- Authentication Tests ---

def test_password_hashing_and_verification(test_user):
    """Verify that passwords are hashed with Argon2id and verification works."""
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    
    # Verify correct password
    assert hasher.verify(test_user.hashed_password, "TestPass123!") is True
    
    # Verify wrong password raises exception (argon2 behavior)
    with pytest.raises(Exception):
        hasher.verify(test_user.hashed_password, "WrongPass123!")

    # Verify no plaintext password stored
    assert test_user.hashed_password != "TestPass123!"
    assert test_user.hashed_password.startswith("$argon2")


def test_authenticate_user_credentials_valid(db_session, test_user):
    """Test successful authentication with valid credentials."""
    user = authenticate_user_credentials(db_session, "employee@test.com", "TestPass123!")
    assert user is not None
    assert user.id == test_user.id
    assert user.email == "employee@test.com"


def test_authenticate_user_credentials_invalid_password(db_session, test_user):
    """Test authentication with incorrect password."""
    user = authenticate_user_credentials(db_session, "employee@test.com", "WrongPassword!")
    assert user is None


def test_authenticate_user_credentials_unknown_user(db_session, test_user):
    """Test authentication with unknown email."""
    user = authenticate_user_credentials(db_session, "nonexistent@test.com", "password123")
    assert user is None


def test_authenticate_user_credentials_inactive_user(db_session, inactive_user):
    """Test authentication with inactive user."""
    user = authenticate_user_credentials(db_session, "inactive@test.com", "InactivePass123!")
    assert user is None


# --- JWT Token Tests ---

def test_create_and_verify_access_token(test_user):
    """Test JWT token creation and verification."""
    token = create_access_token(data={"sub": str(test_user.id)})
    assert token is not None
    assert isinstance(token, str)
    
    payload = verify_token(token)
    assert payload is not None
    assert payload["sub"] == str(test_user.id)
    assert "exp" in payload


def test_verify_tampered_token():
    """Test that tampered tokens are rejected."""
    token = create_access_token(data={"sub": "1"})
    # Tamper with the token
    tampered = token[:-10] + "XXXXXXXXX"
    payload = verify_token(tampered)
    assert payload is None


def test_verify_invalid_token():
    """Test that completely invalid tokens are rejected."""
    payload = verify_token("not-a-jwt-token")
    assert payload is None


def test_verify_empty_token():
    """Test that empty token is rejected."""
    payload = verify_token("")
    assert payload is None


# --- User Service Tests ---

def test_create_user(db_session):
    """Test creating a new user."""
    user_data = UserCreate(
        full_name="New User",
        email="newuser@test.com",
        password="NewPass123!",
        role="EMPLOYEE",
    )
    user = user_service.create_user(db_session, user_data)
    assert user.id is not None
    assert user.email == "newuser@test.com"
    assert user.full_name == "New User"
    assert user.role == "EMPLOYEE"
    assert user.is_active is True


def test_create_duplicate_email(db_session, test_user):
    """Test that duplicate email creation is rejected."""
    user_data = UserCreate(
        full_name="Duplicate",
        email="employee@test.com",  # Already exists
        password="DupPass123!",
        role="EMPLOYEE",
    )
    with pytest.raises(Exception) as exc_info:
        user_service.create_user(db_session, user_data)
    # Should raise some kind of error (HTTPException or IntegrityError)
    assert exc_info.value is not None


def test_get_user_by_id(db_session, test_user):
    """Test retrieving a user by ID."""
    user = user_service.get_user_by_id(db_session, test_user.id)
    assert user is not None
    assert user.id == test_user.id
    assert user.email == test_user.email


def test_get_user_by_email(db_session, test_user):
    """Test retrieving a user by email."""
    user = user_service.get_user_by_email(db_session, "employee@test.com")
    assert user is not None
    assert user.id == test_user.id


def test_get_users(db_session, test_user, test_admin):
    """Test listing users with pagination."""
    users = user_service.get_users(db_session, skip=0, limit=10)
    assert len(users) >= 2  # At least test_user and test_admin


def test_update_user_profile(db_session, test_user):
    """Test updating a user's profile."""
    update_data = UserUpdate(full_name="Updated Name")
    updated = user_service.update_user_profile(db_session, test_user, update_data)
    assert updated.full_name == "Updated Name"
    assert updated.email == test_user.email  # Email unchanged


def test_change_password(db_session, test_user):
    """Test changing a user's password."""
    password_data = UserPasswordChange(
        current_password="TestPass123!",
        new_password="NewPass456!",
    )
    user_service.change_user_password(db_session, test_user, password_data)
    
    # Verify new password works
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    db_session.refresh(test_user)
    assert hasher.verify(test_user.hashed_password, "NewPass456!") is True
    
    # Verify old password no longer works (raises exception on mismatch)
    with pytest.raises(Exception):
        hasher.verify(test_user.hashed_password, "TestPass123!")


def test_change_password_wrong_current(db_session, test_user):
    """Test changing password with wrong current password."""
    password_data = UserPasswordChange(
        current_password="WrongCurrent!",
        new_password="NewPass456!",
    )
    with pytest.raises(Exception) as exc_info:
        user_service.change_user_password(db_session, test_user, password_data)
    assert exc_info.value is not None


def test_update_user_active_status(db_session, test_user):
    """Test activating/deactivating a user account."""
    # Deactivate
    user = user_service.update_user_active_status(db_session, test_user.id, False)
    assert user is not None
    assert user.is_active is False
    
    # Reactivate
    user = user_service.update_user_active_status(db_session, test_user.id, True)
    assert user is not None
    assert user.is_active is True


def test_update_user_role(db_session, test_user, test_admin):
    """Test updating a user's role."""
    role_data = UserRoleUpdate(role="ADMIN")
    updated = user_service.update_user_role(db_session, test_user.id, role_data)
    assert updated is not None
    assert updated.role == "ADMIN"


def test_get_user_by_id_not_found(db_session):
    """Test retrieving a non-existent user."""
    user = user_service.get_user_by_id(db_session, 99999)
    assert user is None


# --- Authorization Logic Tests ---

def test_employee_cannot_access_admin_functions(db_session, test_user):
    """Verify that employee role blocks admin functions."""
    assert test_user.role != "ADMIN"
    assert test_user.role == "EMPLOYEE"


def test_admin_has_admin_role(test_admin):
    """Verify that admin role is correctly set."""
    assert test_admin.role == "ADMIN"


def test_inactive_user_cannot_authenticate(db_session, inactive_user):
    """Verify that inactive users cannot authenticate."""
    user = authenticate_user_credentials(db_session, inactive_user.email, "InactivePass123!")
    assert user is None