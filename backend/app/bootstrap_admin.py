"""Operator-only first administrator provisioning. Never called by HTTP routes."""
import argparse
import sys
from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import UserModel
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserRegisterRequest


def bootstrap_admin(db: Session, account: UserRegisterRequest, *, allow_existing_inspectors=False):
    password_hash = hash_password(account.password)
    UserRepository.lock_enrollment(db)
    try:
        if db.scalar(select(UserModel.user_id).where(UserModel.role == "ADMIN").limit(1)):
            raise ValueError("An administrator already exists, possibly inactive.")
        if not allow_existing_inspectors and db.scalar(select(UserModel.user_id).limit(1)):
            raise ValueError("Users already exist. Verify the installation before using --existing-inspectors.")
        return UserRepository.create_user(
            db, account.username, account.email, password_hash, account.full_name, role="ADMIN", bootstrap=True
        )
    except Exception:
        db.rollback()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--existing-inspectors", action="store_true",
                        help="Allow existing inspectors only when no admin exists.")
    parser.add_argument("--from-env", action="store_true",
                        help="Use explicitly configured ADMIN_BOOTSTRAP_* credentials.")
    args = parser.parse_args()
    try:
        if args.from_env:
            username = settings.admin_bootstrap_username
            email = settings.admin_bootstrap_email
            password = settings.admin_bootstrap_password
            if not all((username, email, password)):
                raise ValueError("All three ADMIN_BOOTSTRAP_* settings are required.")
        else:
            if not sys.stdin.isatty():
                raise ValueError("Run interactively or explicitly supply credentials with --from-env.")
            username = input("Administrator username: ")
            email = input("Administrator email: ")
            password = getpass("Administrator password: ")
            if password != getpass("Confirm password: "):
                raise ValueError("Passwords do not match.")
        account = UserRegisterRequest(
            username=username, email=email, password=password, full_name="System Administrator"
        )
        with SessionLocal() as db:
            bootstrap_admin(db, account, allow_existing_inspectors=args.existing_inspectors)
    except ValidationError:
        parser.error("Use a valid username, email and password of at least eight characters.")
    except ValueError as exc:
        parser.error(str(exc))
    print("First administrator created. Remove any bootstrap credentials from the environment.")


if __name__ == "__main__":
    main()
