"""JWT token creation, verification, and FastAPI RBAC dependencies.

Tokens are signed with HMAC-SHA256 and carry ``sub`` (username), ``role``,
and ``exp`` (24-hour expiry) claims.  The signing key is read from the
``JWT_SECRET_KEY`` environment variable; a development-only fallback is used
when the variable is absent (with a loud warning).
"""

import os
import datetime
import logging

from fastapi import HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

logger = logging.getLogger(__name__)

# ── JWT configuration ────────────────────────────────────────────────────────

_DEV_FALLBACK_SECRET = "nwis-dev-only-secret-DO-NOT-USE-IN-PRODUCTION"
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24


def _get_secret_key() -> str:
    """Return the JWT signing key.

    Reads ``JWT_SECRET_KEY`` from the environment.  If the variable is not
    set, falls back to a clearly-labelled development default and emits a
    warning so the misconfiguration is obvious in logs.
    """
    key = os.environ.get("JWT_SECRET_KEY")
    if key:
        return key
    logger.warning(
        "JWT_SECRET_KEY is not set — using insecure development default. "
        "Set the JWT_SECRET_KEY environment variable before deploying to production."
    )
    return _DEV_FALLBACK_SECRET


SECRET_KEY: str = _get_secret_key()

# ── FastAPI security scheme ──────────────────────────────────────────────────

security = HTTPBearer(
    scheme_name="HTTPBearer",
    bearerFormat="JWT",
    description="Enter the JWT access token received from POST /auth/login. (Swagger UI will automatically include the Bearer prefix).",
)



# ── Token helpers ────────────────────────────────────────────────────────────

def create_token(username: str, role: str) -> str:
    """Create a signed JWT containing *username* and *role* with a 24-hour
    expiry window."""
    try:
        import jwt
    except ImportError as exc:
        raise RuntimeError("JWT authentication requires the pyjwt package") from exc

    payload = {
        "sub": username,
        "role": role,
        "exp": datetime.datetime.now(datetime.timezone.utc)
              + datetime.timedelta(hours=TOKEN_EXPIRE_HOURS),
    }
    return jwt.encode(payload, _get_secret_key(), algorithm=ALGORITHM)


def verify_token(token: str) -> dict:
    """Decode and validate a JWT.  Raises ``HTTPException(401)`` on failure."""
    try:
        import jwt
    except ImportError as exc:
        raise RuntimeError("JWT authentication requires the pyjwt package") from exc

    try:
        payload = jwt.decode(token, _get_secret_key(), algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ── FastAPI dependencies ─────────────────────────────────────────────────────

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> dict:
    """FastAPI dependency that extracts and verifies the Bearer token from
    the ``Authorization`` header.  Returns the decoded JWT payload dict."""
    token = credentials.credentials
    payload = verify_token(token)
    username = payload.get("sub")
    if username:
        try:
            from auth.database import get_user_by_username
            user_record = get_user_by_username(username)
            if user_record is not None and not user_record.get("is_active", 1):
                raise HTTPException(status_code=401, detail="User account is disabled")
        except HTTPException:
            raise
        except Exception:
            pass
    return payload


def require_role(*roles: str):
    """Higher-order FastAPI dependency that restricts access to users whose
    JWT ``role`` claim is in the supplied *roles* set.

    Usage::

        @app.get("/admin-only")
        def admin_view(user: dict = Depends(require_role("admin"))):
            ...
    """
    def role_dependency(user: dict = Security(get_current_user)):
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient privileges")
        return user
    return role_dependency
