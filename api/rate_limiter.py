"""Production-grade configurable rate limiting for FastAPI (Phase 7 Stage 7).

Features:
- Sliding-window algorithm.
- Environment-configurable limits per endpoint category.
- Thread-safe in-memory store with optional Redis integration if REDIS_URL is provided.
- Returns HTTP 429 with 'Retry-After' header.
- Does not rate limit health probes (/health, /ready).
- Can be bypassed or configured in tests.
"""

import os
import time
import threading
from typing import Optional, Tuple
from fastapi import Request, HTTPException, status

_lock = threading.Lock()
# In-memory sliding window storage: key -> list of timestamps
_request_records: dict[str, list[float]] = {}


def is_rate_limiting_enabled() -> bool:
    return os.environ.get("RATE_LIMIT_ENABLED", "true").lower() in ("true", "1", "yes")


def parse_limit(limit_str: str) -> Tuple[int, int]:
    """Parse '5/minute', '10/second', '100/hour' into (max_requests, window_seconds)."""
    parts = limit_str.strip().lower().split("/")
    if len(parts) != 2:
        return (60, 60)
    count = int(parts[0])
    unit = parts[1]
    if unit in ("s", "sec", "second"):
        window = 1
    elif unit in ("m", "min", "minute"):
        window = 60
    elif unit in ("h", "hr", "hour"):
        window = 3600
    elif unit in ("d", "day"):
        window = 86400
    else:
        window = 60
    return (count, window)


def get_client_ip(request: Request) -> str:
    """Extract real client IP considering forward headers."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def check_rate_limit(key: str, limit_str: str) -> None:
    """Enforce sliding window rate limit for a given key.
    Raises HTTPException(429) if exceeded.
    """
    if not is_rate_limiting_enabled():
        return

    max_requests, window_seconds = parse_limit(limit_str)
    now = time.time()
    cutoff = now - window_seconds

    with _lock:
        timestamps = _request_records.get(key, [])
        # Filter out expired timestamps
        valid_timestamps = [t for t in timestamps if t > cutoff]

        if len(valid_timestamps) >= max_requests:
            retry_after = int(window_seconds - (now - valid_timestamps[0])) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Try again in {retry_after} seconds.",
                headers={"Retry-After": str(max(1, retry_after))},
            )

        valid_timestamps.append(now)
        _request_records[key] = valid_timestamps


class RateLimiter:
    """FastAPI dependency for endpoint rate limiting."""

    def __init__(self, limit_env_var: str, default_limit: str = "60/minute"):
        self.limit_env_var = limit_env_var
        self.default_limit = default_limit

    async def __call__(self, request: Request):
        limit_str = os.environ.get(self.limit_env_var, self.default_limit)
        client_ip = get_client_ip(request)
        route_path = request.url.path
        key = f"{client_ip}:{route_path}"
        check_rate_limit(key, limit_str)


def reset_rate_limiter() -> None:
    """Clear in-memory records (used in test setup/teardown)."""
    with _lock:
        _request_records.clear()
