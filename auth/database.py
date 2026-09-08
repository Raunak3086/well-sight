"""SQLite-backed user store with bcrypt password hashing for the NWIS auth system.

Provides thread-safe database access, user CRUD operations, and password
hashing/verification using bcrypt. The database file location is configurable
via the AUTH_DB_PATH environment variable.
"""

import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Optional
import logging

import bcrypt

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "data", "auth.sqlite3")

# Mutable module-level state for database path and thread-local connections.
# Use reset() to reconfigure (e.g. for testing).
_db_path: Optional[str] = None
_local = threading.local()


def _get_db_path() -> str:
    """Return the resolved database file path."""
    global _db_path
    if _db_path is None:
        _db_path = os.environ.get("AUTH_DB_PATH", DEFAULT_DB_PATH)
    return _db_path


def reset(db_path: Optional[str] = None) -> None:
    """Reset database connection and optionally set a new database path.

    Closes any existing thread-local connection and clears the cached path
    so the next call to get_connection() will open a fresh connection.
    Primarily used by tests to point at a temporary database.
    """
    global _db_path
    if db_path is not None:
        _db_path = db_path
    else:
        _db_path = None
    if hasattr(_local, "connection") and _local.connection is not None:
        try:
            _local.connection.close()
        except Exception:
            pass
        _local.connection = None


def get_connection() -> sqlite3.Connection:
    """Return a thread-local SQLite connection, creating one if needed."""
    if not hasattr(_local, "connection") or _local.connection is None:
        path = _get_db_path()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        _local.connection = sqlite3.connect(
            path, timeout=30.0, check_same_thread=False, isolation_level=None
        )
        _local.connection.row_factory = sqlite3.Row
        _local.connection.execute("PRAGMA busy_timeout = 30000")
        _local.connection.execute("PRAGMA journal_mode = WAL")
        _local.connection.execute("PRAGMA foreign_keys = ON")
    return _local.connection


# ── Schema initialisation ────────────────────────────────────────────────────

def init_db() -> None:
    """Create the users table if it does not already exist.  Idempotent."""
    conn = get_connection()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            username      TEXT    UNIQUE NOT NULL,
            password_hash TEXT    NOT NULL,
            role          TEXT    NOT NULL DEFAULT 'analyst',
            is_active     INTEGER NOT NULL DEFAULT 1,
            created_at    TEXT    NOT NULL,
            updated_at    TEXT    NOT NULL
        )
    """)
    conn.commit()
    logger.debug("Auth database initialised at %s", _get_db_path())


# ── Password hashing ────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    """Return a bcrypt hash of *password*."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Return True when *password* matches *password_hash*."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# ── User CRUD ────────────────────────────────────────────────────────────────

def create_user(username: str, password: str, role: str = "analyst") -> Optional[dict]:
    """Insert a new user with a hashed password.  Returns the user dict or
    None if a user with the same username already exists."""
    conn = get_connection()
    now = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(password)
    try:
        conn.execute(
            "INSERT INTO users (username, password_hash, role, is_active, created_at, updated_at) "
            "VALUES (?, ?, ?, 1, ?, ?)",
            (username, pw_hash, role, now, now),
        )
        conn.commit()
        return get_user_by_username(username)
    except sqlite3.IntegrityError:
        return None


def get_user_by_username(username: str) -> Optional[dict]:
    """Look up a user by username.  Returns a dict or None."""
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM users WHERE username = ?", (username,)
    ).fetchone()
    return dict(row) if row else None


def get_user_by_id(user_id: int) -> Optional[dict]:
    """Look up a user by primary key.  Returns a dict or None."""
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    return dict(row) if row else None


# ── Authentication ───────────────────────────────────────────────────────────

def authenticate_user(username: str, password: str) -> Optional[dict]:
    """Validate credentials and return the user dict, or None on failure.

    Returns None if:
    - the username does not exist
    - the password does not match
    - the user account is disabled (is_active == 0)
    """
    user = get_user_by_username(username)
    if user is None:
        return None
    if not user["is_active"]:
        return None
    if not verify_password(password, user["password_hash"]):
        return None
    return user


def list_users() -> list[dict]:
    """Return all users ordered by ID."""
    conn = get_connection()
    rows = conn.execute("SELECT * FROM users ORDER BY id ASC").fetchall()
    return [dict(r) for r in rows]


def update_user(
    user_id: int,
    role: Optional[str] = None,
    is_active: Optional[bool] = None,
) -> Optional[dict]:
    """Update role or active status for a user."""
    user = get_user_by_id(user_id)
    if not user:
        return None

    conn = get_connection()
    now = datetime.now(timezone.utc).isoformat()
    new_role = role if role is not None else user["role"]
    new_active = int(is_active) if is_active is not None else user["is_active"]

    conn.execute(
        "UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE id = ?",
        (new_role, new_active, now, user_id),
    )
    conn.commit()
    return get_user_by_id(user_id)


def update_password(user_id: int, new_password: str) -> bool:
    """Update a user's password with a new bcrypt hash."""
    user = get_user_by_id(user_id)
    if not user:
        return False
    pw_hash = hash_password(new_password)
    now = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    conn.execute(
        "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
        (pw_hash, now, user_id),
    )
    conn.commit()
    return True


def delete_user(user_id: int) -> bool:
    """Delete a user by ID."""
    user = get_user_by_id(user_id)
    if not user:
        return False
    conn = get_connection()
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    return True


def sanitize_user(user: dict) -> dict:
    """Return a shallow copy of user dict with password_hash removed."""
    u = dict(user)
    u.pop("password_hash", None)
    return u

