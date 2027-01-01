import uuid
from typing import Optional, List
from sqlalchemy.orm import Session
from sqlalchemy import select, func, text
from sqlalchemy.exc import IntegrityError

from app.core.audit import commit_change
from app.models.user import UserModel


class DuplicateIdentity(ValueError):
    """An account already uses this sign-in identifier."""


class UserRepository:
    """
    Repository layer for PostgreSQL persistence operations on Users.
    """

    @staticmethod
    def lock_enrollment(db: Session) -> None:
        # Serialize the case-insensitive checks and insert across PostgreSQL workers.
        # Shared by bootstrap and enrollment without granting account UPDATE to the API.
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended('drishti.enrollment', 0))"))

    @staticmethod
    def create_user(
        db: Session,
        username: str,
        email: str,
        password_hash: str,
        full_name: str,
        role: str = "INSPECTOR", *, bootstrap: bool = False
    ) -> UserModel:
        """Persists a new user record."""
        user = UserModel(
            user_id=str(uuid.uuid4()),
            username=username.strip(),
            email=email.strip().lower(),
            password_hash=password_hash,
            full_name=full_name.strip(),
            role=role.upper(),
            is_active=True
        )
        try:
            UserRepository.lock_enrollment(db)
            if UserRepository.get_by_username_or_email(db, user.username):
                raise DuplicateIdentity("Username is already taken.")
            if UserRepository.get_by_username_or_email(db, user.email):
                raise DuplicateIdentity("Email is already registered.")
            db.add(user)
            commit_change(db, user.user_id, operator="bootstrap_admin" if bootstrap else None)
        except IntegrityError as exc:
            db.rollback()
            if getattr(exc.orig, "pgcode", None) == "23505" or "UNIQUE constraint failed" in str(exc.orig):
                raise DuplicateIdentity("Username or email is already registered.") from exc
            raise
        except Exception:
            db.rollback()
            raise
        db.refresh(user)
        return user

    @staticmethod
    def get_by_id(db: Session, user_id: str) -> Optional[UserModel]:
        """Looks up a user by UUID."""
        stmt = select(UserModel).where(UserModel.user_id == user_id)
        return db.scalars(stmt).first()

    @staticmethod
    def get_by_username(db: Session, username: str) -> Optional[UserModel]:
        """Looks up a user by username."""
        stmt = select(UserModel).where(func.lower(UserModel.username) == username.strip().lower())
        return db.scalars(stmt).first()

    @staticmethod
    def get_by_email(db: Session, email: str) -> Optional[UserModel]:
        """Looks up a user by email."""
        stmt = select(UserModel).where(func.lower(UserModel.email) == email.strip().lower())
        return db.scalars(stmt).first()

    @staticmethod
    def get_by_username_or_email(db: Session, identifier: str) -> Optional[UserModel]:
        """Looks up a user by either username or email."""
        clean = identifier.strip().lower()
        stmt = select(UserModel).where(
            (func.lower(UserModel.username) == clean) | (func.lower(UserModel.email) == clean)
        )
        return db.scalars(stmt).first()

    @staticmethod
    def list_users(db: Session, skip: int = 0, limit: int = 50) -> List[UserModel]:
        """Lists users with pagination."""
        stmt = select(UserModel).order_by(UserModel.created_at.desc()).offset(skip).limit(limit)
        return list(db.scalars(stmt).all())
