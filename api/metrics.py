"""Lightweight observability, metrics, and correlation IDs for NWIS (Phase 7 Stage 10).

Tracks application health, request throughput, latencies, and security events.
"""

import time
import threading
from typing import Dict, Any, Optional

_lock = threading.Lock()

_metrics: Dict[str, Any] = {
    "requests_total": 0,
    "requests_by_status": {},
    "auth_failures_total": 0,
    "rbac_denials_total": 0,
    "rate_limit_events_total": 0,
    "start_time": time.time(),
}

_ws_client_count: int = 0
_inference_latencies: list = []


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


def record_ws_clients(count: int) -> None:
    global _ws_client_count
    with _lock:
        _ws_client_count = count


def record_inference_latency(duration_ms: float) -> None:
    with _lock:
        _inference_latencies.append(duration_ms)
        if len(_inference_latencies) > 1000:
            _inference_latencies.pop(0)


def _percentile(data: list, pct: int) -> Optional[float]:
    if not data:
        return None
    sorted_data = sorted(data)
    idx = int(len(sorted_data) * pct / 100)
    return round(sorted_data[min(idx, len(sorted_data) - 1)], 2)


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
            "ws_client_count": _ws_client_count,
            "inference_latency_p50_ms": _percentile(_inference_latencies, 50),
            "inference_latency_p99_ms": _percentile(_inference_latencies, 99),
        }
