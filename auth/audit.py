"""Centralized, tamper-resistant Audit Logging for NWIS (Phase 7 Stage 6).

Records security and operational events without sensitive data (passwords, tokens).
Audit logging is fail-safe: failures during logging do not crash business logic.
"""

import json
import logging
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

logger = logging.getLogger("nwis.audit")
_local = threading.local()

DEFAULT_AUDIT_DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "audit.sqlite3"
)


def _get_audit_db_path() -> str:
    return os.environ.get("AUDIT_DB_PATH", DEFAULT_AUDIT_DB_PATH)


def get_audit_connection() -> sqlite3.Connection:
    if not hasattr(_local, "connection") or _local.connection is None:
        path = _get_audit_db_path()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        _local.connection = sqlite3.connect(
            path, timeout=30.0, check_same_thread=False, isolation_level=None
        )
        _local.connection.row_factory = sqlite3.Row
        _local.connection.execute("PRAGMA busy_timeout = 30000")
        _local.connection.execute("PRAGMA journal_mode = WAL")
    return _local.connection


def init_audit_db() -> None:
    conn = get_audit_connection()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS audit_logs (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp    TEXT NOT NULL,
            username     TEXT,
            user_id      INTEGER,
            action       TEXT NOT NULL,
            resource     TEXT NOT NULL,
            resource_id  TEXT,
            method       TEXT,
            endpoint     TEXT,
            status       TEXT NOT NULL,
            details_json TEXT
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_audit_username ON audit_logs(username)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp)")


def log_audit_event(
    action: str,
    resource: str,
    user: Optional[Dict[str, Any]] = None,
    username: Optional[str] = None,
    user_id: Optional[int] = None,
    resource_id: Optional[str] = None,
    method: Optional[str] = None,
    endpoint: Optional[str] = None,
    status: str = "success",
    details: Optional[Dict[str, Any]] = None,
) -> bool:
    """Record an audit log entry. Guaranteed fail-safe: never raises exceptions to callers."""
    try:
        uname = username or (user.get("sub") if user else None) or (user.get("username") if user else None)
        uid = user_id or (user.get("id") if user else None)

        # Sanitize details: strictly remove any passwords, hashes, tokens
        safe_details = {}
        if details:
            for k, v in details.items():
                k_lower = str(k).lower()
                if any(bad in k_lower for bad in ("pass", "token", "secret", "auth", "key", "cred")):
                    continue
                safe_details[str(k)] = str(v)[:500]

        now = datetime.now(timezone.utc).isoformat()
        conn = get_audit_connection()
        conn.execute(
            """
            INSERT INTO audit_logs (
                timestamp, username, user_id, action, resource,
                resource_id, method, endpoint, status, details_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                now, uname, uid, action, resource,
                str(resource_id) if resource_id else None,
                method, endpoint, status,
                json.dumps(safe_details) if safe_details else None,
            ),
        )
        return True
    except Exception as exc:
        logger.error(f"Audit log failed (fail-safe bypassed): {exc}")
        return False


def get_audit_logs(
    limit: int = 100,
    action: Optional[str] = None,
    username: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Retrieve audit events (for admin inspection)."""
    try:
        conn = get_audit_connection()
        clauses = []
        params = []
        if action:
            clauses.append("action = ?")
            params.append(action)
        if username:
            clauses.append("username = ?")
            params.append(username)

        where_clause = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        query = f"SELECT * FROM audit_logs {where_clause} ORDER BY id DESC LIMIT ?"
        params.append(limit)

        rows = conn.execute(query, tuple(params)).fetchall()
        return [dict(r) for r in rows]
    except Exception as exc:
        logger.error(f"Failed to fetch audit logs: {exc}")
        return []


def reset_audit_db(custom_path: Optional[str] = None) -> None:
    """Close and reset audit connection (used in unit tests)."""
    if hasattr(_local, "connection") and _local.connection is not None:
        try:
            _local.connection.close()
        except Exception:
            pass
        _local.connection = None
    if custom_path:
        os.environ["AUDIT_DB_PATH"] = custom_path
    init_audit_db()
