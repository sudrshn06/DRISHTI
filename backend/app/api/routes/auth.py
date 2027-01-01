from datetime import datetime, timezone
from uuid import uuid4
from sqlalchemy import delete, func
from sqlalchemy.dialects.postgresql import insert
from fastapi.security import HTTPAuthorizationCredentials
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.audit import authenticated, commit_change
from app.db.session import get_db
from app.models.user import UserModel, RevokedToken
from app.schemas.user import (
    LoginRequest,
    TokenResponse,
    UserResponse,
    UserCreate,
    UserRegisterRequest
)
from app.repositories.user_repository import DuplicateIdentity, UserRepository
from app.core.security import hash_password, verify_password, create_access_token, decode_access_token
from app.api.deps import get_current_user, require_admin, http_bearer
from app.core.rate_limit import limit_login, limit_registration


_DUMMY_HASH = hash_password(uuid4().hex)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _provision(db: Session, account: UserRegisterRequest, role: str, conflict_status: int):
    try:
        user = UserRepository.create_user(
            db=db,
            username=account.username,
            email=account.email,
            password_hash=hash_password(account.password),
            full_name=account.full_name,
            role=role,
        )
    except DuplicateIdentity as exc:
        raise HTTPException(status_code=conflict_status, detail=str(exc)) from exc
    return UserResponse.model_validate(user)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(require_admin), Depends(limit_registration)])
def register(user_in: UserRegisterRequest, db: Session = Depends(get_db)):
    """Enroll a verified officer. Only an active administrator may issue access."""
    return _provision(db, user_in, "INSPECTOR", status.HTTP_409_CONFLICT)


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(limit_login)])
def login(request: LoginRequest, db: Session = Depends(get_db)):
    """
    Authenticates a user with username/email and password.
    Returns a signed JWT access token.
    """
    user = UserRepository.get_by_username_or_email(db, request.username)
    verified = verify_password(request.password, user.password_hash if user else _DUMMY_HASH)
    if not user or not user.is_active or not verified:
        raise HTTPException(
            status_code=401, detail="Invalid username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    authenticated(user.user_id)
    # Generate JWT token
    token = create_access_token(
        user_id=user.user_id,
        role=user.role,
        username=user.username,
        session_version=user.session_version,
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )

@router.post("/logout", status_code=204)
def logout(credentials: HTTPAuthorizationCredentials = Depends(http_bearer),
           current_user: UserModel = Depends(get_current_user), db: Session = Depends(get_db)):
    # Expiry may occur between dependency validation and this handler.
    from jwt import ExpiredSignatureError
    try:
        claims = decode_access_token(credentials.credentials)
    except ExpiredSignatureError:
        return
    db.execute(delete(RevokedToken).where(RevokedToken.expires_at <= func.now()))
    db.execute(insert(RevokedToken).values(
        jti=claims["jti"], expires_at=datetime.fromtimestamp(claims["exp"], timezone.utc)
    ).on_conflict_do_nothing())
    commit_change(db, current_user.user_id)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: UserModel = Depends(get_current_user)):
    """
    Returns the authenticated user's profile.
    """
    return UserResponse.model_validate(current_user)

@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(require_admin), Depends(limit_registration)])
def create_user(user_in: UserCreate, db: Session = Depends(get_db)):
    """Administrative provisioning for either supported role."""
    return _provision(db, user_in, user_in.role.value, status.HTTP_400_BAD_REQUEST)


@router.get("/users", response_model=List[UserResponse])
async def list_users(
    skip: int = 0,
    limit: int = 50,
    admin: UserModel = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Administrative endpoint to list system users.
    """
    users = UserRepository.list_users(db, skip=skip, limit=limit)
    return [UserResponse.model_validate(u) for u in users]
