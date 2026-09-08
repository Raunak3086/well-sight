"""Durable ingestion-job status storage.

The API keeps a small in-memory cache for fast reads, but SQLite is the source
of truth so status survives worker restarts and can be inspected by another
process.
"""

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


class JobStore:
    def __init__(self, path: str | Path = "data/pipeline_status.sqlite3"):
        self.path = str(path)
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _init_db(self):
        with sqlite3.connect(self.path) as db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS pipeline_jobs (
                    doc_id TEXT PRIMARY KEY,
                    status_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)
            db.commit()

    @contextmanager
    def _connection(self):
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path)
        try:
            db.execute("""
                CREATE TABLE IF NOT EXISTS pipeline_jobs (
                    doc_id TEXT PRIMARY KEY,
                    status_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def set(self, doc_id: str, status: dict[str, Any]) -> dict[str, Any]:
        payload = dict(status)
        payload["updated_at"] = datetime.now(timezone.utc).isoformat()
        with self._connection() as db:
            db.execute(
                "INSERT INTO pipeline_jobs(doc_id, status_json, updated_at) VALUES (?, ?, ?) "
                "ON CONFLICT(doc_id) DO UPDATE SET status_json=excluded.status_json, updated_at=excluded.updated_at",
                (doc_id, json.dumps(payload), payload["updated_at"]),
            )
        return payload

    def get(self, doc_id: str) -> dict[str, Any] | None:
        with self._connection() as db:
            row = db.execute("SELECT status_json FROM pipeline_jobs WHERE doc_id = ?", (doc_id,)).fetchone()
        return json.loads(row[0]) if row else None

    def list_recent(self, limit: int = 20) -> list[dict[str, Any]]:
        """Returns the most recent pipeline job records ordered by updated_at descending."""
        with self._connection() as db:
            rows = db.execute(
                "SELECT status_json FROM pipeline_jobs ORDER BY updated_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [json.loads(row[0]) for row in rows]
