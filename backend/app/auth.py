"""Authentication utilities and routes for harvik_space."""

import secrets
import time
import uuid
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, Form, Header, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jwt.exceptions import PyJWTError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import User, get_db
from app.redis_client import (
    check_rate_limit,
    is_token_revoked,
    revoke_token_jti,
    revoke_user_tokens,
    store_ws_ticket,
)
from app.schemas import UserPasswordChange, UserResponse, UserUpdate, WsTicketResponse
from app.services import user_service
from app.services.audit_service import create_audit_log
from app.websocket import manager

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


def create_access_token(data: dict, expires_delta: Optional[int] = None) -> str:
    """Create a JWT access token with jti and iat claims for revocation support."""
    to_encode = data.copy()
    now = time.time()
    expire = now + (expires_delta if expires_delta is not None else settings.access_token_expire_minutes * 60)
    to_encode.update(
        {
            "exp": expire,
            "iat": now,
            "jti": uuid.uuid4().hex,
        }
    )
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)


def verify_token(token: str) -> Optional[dict]:
    """Verify and decode a JWT token."""
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        return payload
    except PyJWTError:
        return None


def authenticate_user_credentials(db: Session, email: str, password: str) -> Optional[User]:
    """Authenticate a user by email and password."""
    normalized = email.strip().lower()
    user = db.query(User).filter(User.email == normalized).first()
    if not user:
        return None
    if not user.verify_password(password):
        return None
    if not user.is_active:
        return None
    return user


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Get the current authenticated user from JWT token."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        raw_sub = payload.get("sub")
        if raw_sub is None:
            raise credentials_exception
        user_id = int(raw_sub)
    except (PyJWTError, ValueError, TypeError):
        raise credentials_exception

    if is_token_revoked(payload.get("jti"), user_id, payload.get("iat")):
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
    db.expunge(user)
    db.rollback()
    return user


def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Get the current active authenticated user."""
    if not current_user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user")
    return current_user


def get_current_admin_user(
    current_user: User = Depends(get_current_active_user),
) -> User:
    """Get the current authenticated admin user."""
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user


def include_auth_routes(app: FastAPI) -> None:
    """Include authentication and self-profile routes in the FastAPI app."""

    @app.post("/token", response_model=dict)
    async def login(
        request: Request,
        username: str = Form(...),
        password: str = Form(...),
        db: Session = Depends(get_db),
    ):
        """Login endpoint - verifies credentials and returns a JWT access token."""
        client_ip = request.client.host if request.client else "unknown"
        account_key = f"{client_ip}:{username.strip().lower()}"

        if not check_rate_limit(
            "login", account_key, settings.rate_limit_login_max, settings.rate_limit_login_window
        ) or not check_rate_limit(
            "login_ip", client_ip, settings.rate_limit_login_ip_max, settings.rate_limit_login_window
        ):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Please try again later.",
            )

        user = authenticate_user_credentials(db, username, password)
        if not user:
            create_audit_log(
                db,
                actor_id=None,
                action="login_failed",
                target_type="user",
                details=f"Failed login attempt for email: {username.strip().lower()}",
                ip_address=client_ip,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )

        access_token_expires = settings.access_token_expire_minutes * 60
        access_token = create_access_token(
            data={"sub": str(user.id)}, expires_delta=access_token_expires
        )
        create_audit_log(
            db,
            actor_id=user.id,
            action="login",
            target_type="user",
            target_id=user.id,
            details=f"User {user.email} logged in",
            ip_address=client_ip,
        )
        return {"access_token": access_token, "token_type": "bearer"}

    @app.post("/logout")
    async def logout(
        request: Request,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        """Logout endpoint - revokes current token in Redis and disconnects its WebSockets."""
        client_ip = request.client.host if request.client else "unknown"
        if authorization and authorization.lower().startswith("bearer "):
            token = authorization.split(" ", 1)[1].strip()
            payload = verify_token(token)
            if payload and payload.get("jti") and payload.get("exp"):
                revoke_token_jti(payload["jti"], float(payload["exp"]))
                try:
                    sub_val = payload.get("sub")
                    actor_id = int(sub_val) if isinstance(sub_val, (str, int)) else None
                except (ValueError, TypeError):
                    actor_id = None
                if actor_id is not None:
                    manager.dispatch_revocation(actor_id, jti=str(payload["jti"]))
                create_audit_log(
                    db,
                    actor_id=actor_id,
                    action="logout",
                    target_type="user",
                    target_id=actor_id,
                    ip_address=client_ip,
                )
        return {"message": "Successfully logged out"}

    @app.post("/api/ws/ticket", response_model=WsTicketResponse)
    async def create_ws_ticket(
        request: Request,
        token: str = Depends(oauth2_scheme),
        current_user: User = Depends(get_current_active_user),
    ):
        """Issue a short-lived single-use WebSocket ticket so JWTs never appear in URLs."""
        client_ip = request.client.host if request.client else "unknown"
        if not check_rate_limit(
            "ws_ticket",
            f"{current_user.id}:{client_ip}",
            settings.rate_limit_token_max,
            settings.rate_limit_token_window,
        ):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many WebSocket ticket requests. Please wait and try again.",
            )
        payload = verify_token(token)
        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials",
            )
        ticket = secrets.token_urlsafe(32)
        store_ws_ticket(
            ticket=ticket,
            user_id=current_user.id,
            jti=payload.get("jti"),
            iat=payload.get("iat"),
            ttl_seconds=30,
        )
        return WsTicketResponse(ticket=ticket, expires_in=30)

    @app.get("/api/user/profile", response_model=UserResponse)
    async def get_user_profile(
        current_user: User = Depends(get_current_active_user),
    ):
        """Get the current user's profile."""
        return current_user

    @app.put("/api/user/profile", response_model=UserResponse)
    async def update_own_profile(
        user_data: UserUpdate,
        current_user: User = Depends(get_current_active_user),
        db: Session = Depends(get_db),
    ):
        """Update the current user's profile."""
        return user_service.update_user_profile(db, current_user, user_data)

    @app.put("/api/user/change-password")
    async def change_password(
        request: Request,
        password_data: UserPasswordChange,
        current_user: User = Depends(get_current_active_user),
        db: Session = Depends(get_db),
    ):
        """Change the current user's password, revoke older tokens, and disconnect WebSockets."""
        user_service.change_user_password(db, current_user, password_data)
        revoke_user_tokens(current_user.id)
        manager.dispatch_revocation(current_user.id)
        client_ip = request.client.host if request.client else "unknown"
        create_audit_log(
            db,
            actor_id=current_user.id,
            action="change_password",
            target_type="user",
            target_id=current_user.id,
            ip_address=client_ip,
        )
        return {"message": "Password changed successfully"}
