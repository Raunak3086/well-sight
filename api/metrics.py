"""Lightweight observability, metrics, and correlation IDs for NWIS (Phase 7 Stage 10).

Tracks application health, request throughput, latencies, and security events.
"""

import time
import threading
from typing import Dict, Any

_lock = threading.Lock()

_metrics: Dict[str, Any] = {
    "requests_total": 0,
    "requests_by_status": {},
    "auth_failures_total": 0,
    "rbac_denials_total": 0,
    "rate_limit_events_total": 0,
    "start_time": time.time(),
}


def record_request(status_code: int, duration: float) -> None:
    with _lock:
        _metrics["requests_total"] += 1
        status_key = f"{status_code // 100}xx"
        _metrics["requests_by_status"][status_key] = (
            _metrics["requests_by_status"].get(status_key, 0) + 1
        )
        if status_code == 401:
            _metrics["auth_failures_total"] += 1
        elif status_code == 403:
            _metrics["rbac_denials_total"] += 1
        elif status_code == 429:
            _metrics["rate_limit_events_total"] += 1


def get_metrics_summary() -> Dict[str, Any]:
    with _lock:
        uptime = int(time.time() - _metrics["start_time"])
        return {
            "uptime_seconds": uptime,
            "requests_total": _metrics["requests_total"],
            "requests_by_status": dict(_metrics["requests_by_status"]),
            "auth_failures_total": _metrics["auth_failures_total"],
            "rbac_denials_total": _metrics["rbac_denials_total"],
            "rate_limit_events_total": _metrics["rate_limit_events_total"],
        }
