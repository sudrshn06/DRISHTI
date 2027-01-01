"""Trusted operator only. Verify identity and authorization out of band first."""
import argparse
from getpass import getpass
import sys

from pydantic import ValidationError
from sqlalchemy import select

from app.core.audit import commit_change
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import UserModel
from app.schemas.user import UserRegisterRequest


def recover(db, user_id, password=None):
    user = db.scalar(select(UserModel).where(UserModel.user_id == user_id).with_for_update())
    if user is None:
        raise ValueError("Unknown account.")
    if password is None:
        user.session_version += 1
    else:
        UserRegisterRequest(username=user.username, email=user.email,
                            full_name=user.full_name, password=password)
        user.password_hash = hash_password(password)
        # PostgreSQL invalidates all earlier sessions in the same transaction.
    commit_change(db, user.user_id, operator="revoke_sessions" if password is None else "reset_password")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("user_id")
    parser.add_argument("--reset-password", action="store_true")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        parser.error("Interactive terminal required.")
    if input("Confirm verified account by repeating its ID: ") != args.user_id:
        parser.error("Account mismatch.")
    password = None
    if args.reset_password:
        password = getpass("New passphrase: ")
        if password != getpass("Repeat passphrase: "):
            parser.error("Passphrase mismatch.")
    with SessionLocal() as db:
        try:
            recover(db, args.user_id, password)
        except ValidationError:
            parser.error("Check account details and choose a stronger passphrase.")
        except ValueError:
            parser.error("Invalid account or passphrase.")
    print("Previous sessions revoked. Account role and active state unchanged.")


if __name__ == "__main__":
    main()
