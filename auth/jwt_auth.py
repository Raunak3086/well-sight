import os
import datetime
from fastapi import HTTPException, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import logging

logger = logging.getLogger(__name__)

SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "default-demo-secret-key-1234")
ALGORITHM = "HS256"

# In-memory user store
USERS = {
    "admin": {"password": "admin123", "role": "admin"},
    "engineer": {"password": "drill2024", "role": "engineer"},
    "analyst": {"password": "data2024", "role": "analyst"},
}

security = HTTPBearer()

def create_token(username: str, role: str) -> str:
    try:
        import jwt
    except ImportError as exc:
        raise RuntimeError("JWT authentication requires the pyjwt package") from exc
    payload = {
        "sub": username,
        "role": role,
        "exp": datetime.datetime.utcnow() + datetime.timedelta(hours=24)
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token

def verify_token(token: str) -> dict:
    try:
        import jwt
    except ImportError as exc:
        raise RuntimeError("JWT authentication requires the pyjwt package") from exc
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def get_current_user(credentials: HTTPAuthorizationCredentials = Security(security)):
    token = credentials.credentials
    payload = verify_token(token)
    return payload

def require_role(*roles: str):
    def role_dependency(user: dict = Security(get_current_user)):
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient privileges")
        return user
    return role_dependency
