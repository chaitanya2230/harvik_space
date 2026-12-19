"""Authentication utilities for harvik_space."""

import time
from jose import JWTError, jwt
from fastapi import Depends, FastAPI, HTTPException, Request, status, Form
from fastapi.security import OAuth2PasswordBearer
from typing import Optional

from app.database import SessionLocal, User
from app.config import settings
from app.schemas import UserUpdate, UserPasswordChange, UserResponse
from app.services.user_service import (
    get_user_by_id, update_user_profile, change_user_password,
    verify_password
)


# Argon2 password hasher
from argon2 import PasswordHasher
password_hasher = PasswordHasher()


# OAuth2 password bearer token transport
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


# --- Security Utilities ---

def create_access_token(data: dict, expires_delta: Optional[int] = None) -> str:
    """Create a JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = time.time() + expires_delta
    else:
        expire = time.time() + settings.access_token_expire_minutes * 60
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return encoded_jwt


def verify_token(token: str) -> Optional[dict]:
    """Verify and decode a JWT token."""
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        return payload
    except JWTError:
        return None


def authenticate_user_password(password: str, hashed_password: str) -> bool:
    """Verify a password against the hashed password."""
    try:
        return password_hasher.verify(hashed_password, password)
    except Exception:
        return False


def get_db():
    """Get database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def authenticate_user_credentials(db, email: str, password: str) -> Optional[User]:
    """Authenticate a user by email and password."""
    user = db.query(User).filter(User.email == email).first()
    if not user:
        return None
    if not user.verify_password(password):
        return None
    if not user.is_active:
        return None
    return user


def get_current_user(
    token: str = Depends(oauth2_scheme), db=Depends(get_db)
) -> User:
    """Get the current authenticated user from JWT token."""
    credentials_exception = HTTPException(
        status_code=401,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token, settings.secret_key, algorithms=[settings.algorithm]
        )
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.id == int(user_id)).first()
    if user is None:
        raise credentials_exception
    return user


def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Get the current active authenticated user."""
    if not current_user.is_active:
        raise HTTPException(status_code=403, detail="Inactive user")
    return current_user


def get_current_admin_user(
    current_user: User = Depends(get_current_active_user),
) -> User:
    """Get the current authenticated admin user."""
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


# --- Auth Routes ---

def include_auth_routes(app: FastAPI):
    """Include authentication routes in the FastAPI app."""
    
    @app.post("/token", response_model=dict)
    async def login(
        username: str = Form(...),
        password: str = Form(...),
    ):
        """Login endpoint - returns JWT access token."""
        db = SessionLocal()
        try:
            user = authenticate_user_credentials(db, username, password)
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Incorrect email or password",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            access_token_expires = settings.access_token_expire_minutes * 60
            access_token = create_access_token(
                data={"sub": str(user.id)}, expires_delta=access_token_expires
            )
            return {"access_token": access_token, "token_type": "bearer"}
        finally:
            db.close()

    @app.post("/logout")
    async def logout():
        """Logout endpoint - invalidates the current session."""
        # JWT tokens are stateless; logout is handled client-side
        # by removing the token from storage
        return {"message": "Successfully logged out"}

    @app.get("/api/user/profile", response_model=UserResponse)
    async def get_user_profile(
        current_user: User = Depends(get_current_active_user),
    ):
        """Get the current user's profile."""
        return current_user

    @app.put("/api/user/profile", response_model=UserResponse)
    async def update_user_profile(
        user_data: UserUpdate,
        current_user: User = Depends(get_current_active_user),
        db=Depends(get_db),
    ):
        """Update the current user's profile."""
        return update_user_profile(db, current_user, user_data)

    @app.put("/api/user/change-password")
    async def change_password(
        password_data: UserPasswordChange,
        current_user: User = Depends(get_current_active_user),
        db=Depends(get_db),
    ):
        """Change the current user's password."""
        change_user_password(db, current_user, password_data)
        return {"message": "Password changed successfully"}