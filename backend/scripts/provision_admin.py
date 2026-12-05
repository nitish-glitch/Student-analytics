"""Standalone admin provisioning procedure for EduAI.

Usage (interactive owner-approved operation only):
    python scripts/provision_admin.py --promote-email admin@example.edu

Or create a new dedicated admin account interactively (prompts securely via getpass):
    python scripts/provision_admin.py --create-email admin@example.edu --full-name "Platform Admin"

This script NEVER ships default passwords and NEVER runs automatically during server startup.
"""

import argparse
import getpass
import sys

from app.database import SessionLocal
from app.models import User
from app.security import hash_password


def promote_existing_user(email: str) -> int:
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email.strip().lower()).first()
        if user is None:
            print(f"Error: No account found with email '{email}'.", file=sys.stderr)
            return 1
        user.role = "admin"
        user.is_active = True
        db.commit()
        print(f"Promoted user id={user.id} ({user.email}) to role='admin'.")
        return 0
    finally:
        db.close()


def create_dedicated_admin(email: str, full_name: str) -> int:
    normalized_email = email.strip().lower()
    password = getpass.getpass("Enter strong password for new admin account (min 8 chars): ")
    if len(password) < 8:
        print("Error: Password must be at least 8 characters.", file=sys.stderr)
        return 1
    confirm = getpass.getpass("Confirm admin password: ")
    if password != confirm:
        print("Error: Passwords do not match.", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == normalized_email).first()
        if existing is not None:
            print("Error: Account already exists. Use --promote-email instead.", file=sys.stderr)
            return 1
        user = User(
            full_name=full_name.strip(),
            email=normalized_email,
            password_hash=hash_password(password),
            role="admin",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        print(f"Created dedicated admin user id={user.id} ({user.email}).")
        return 0
    finally:
        db.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision an EduAI administrator account.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--promote-email", help="Existing user email to promote to admin.")
    group.add_argument("--create-email", help="New dedicated admin email to create interactively.")
    parser.add_argument("--full-name", default="EduAI Administrator", help="Full name when creating a new admin.")

    args = parser.parse_args()
    if args.promote_email:
        return promote_existing_user(args.promote_email)
    return create_dedicated_admin(args.create_email, args.full_name)


if __name__ == "__main__":
    raise SystemExit(main())
