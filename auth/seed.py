"""Seed the authentication database with demo users.

Run standalone:   python -m auth.seed
Or call seed_demo_users() at application startup (idempotent).

The demo credentials below are the same ones shown on the login page.
After seeding, passwords exist ONLY as bcrypt hashes in the SQLite database;
this file is a one-time setup utility, not part of the running auth system.
"""

import logging
from auth.database import init_db, create_user, get_user_by_username

logger = logging.getLogger(__name__)

# Demo accounts — same credentials as displayed on the frontend login page.
# Passwords are hashed by create_user() and never stored in plaintext.
_DEMO_USERS = [
    {"username": "admin",    "password": "admin123",  "role": "admin"},
    {"username": "engineer", "password": "drill2024", "role": "engineer"},
    {"username": "analyst",  "password": "data2024",  "role": "analyst"},
]


def seed_demo_users() -> None:
    """Insert demo users if they do not already exist.  Idempotent."""
    init_db()
    for entry in _DEMO_USERS:
        existing = get_user_by_username(entry["username"])
        if existing:
            logger.debug("User '%s' already exists — skipping.", entry["username"])
        else:
            create_user(entry["username"], entry["password"], entry["role"])
            logger.info("Created demo user: %s (%s)", entry["username"], entry["role"])


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    seed_demo_users()
    print("Demo users seeded successfully.")
