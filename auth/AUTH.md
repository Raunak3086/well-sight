# Authentication Module (`auth/`)

## 1. Overview

The `auth/` package provides token-based authentication and Role-Based Access Control (RBAC) for the Well-Sight API. It leverages JSON Web Tokens (JWT) using the **HMAC-SHA256 (`HS256`)** algorithm to sign and verify claims with a standard 24-hour expiration window. Integration with FastAPI is provided via `HTTPBearer` security schemes and reusable dependency functions that enforce role authorization at route handlers.

---

## 2. Directory Structure

```text
auth/
├── __init__.py       # Package marker
├── jwt_auth.py       # Core JWT token creation, verification, and FastAPI RBAC dependencies
└── AUTH.md           # Authentication architecture and usage documentation
```

---

## 3. File Descriptions

### [`__init__.py`](file:///d:/PROJECTS/well-sight/auth/__init__.py)
Package initialization marker exposing the `auth` module namespace.

### [`jwt_auth.py`](file:///d:/PROJECTS/well-sight/auth/jwt_auth.py)
Core authentication and authorization module containing:

- **In-Memory User Store (`USERS`)**: Demo dictionary mapping usernames to passwords and assigned roles.
- **`create_token(username: str, role: str) -> str`**: Encodes a signed JWT payload containing `sub` (subject/username), `role`, and `exp` (timestamp 24 hours from creation) using `PyJWT`.
- **`verify_token(token: str) -> dict`**: Decodes and validates incoming tokens. Raises `HTTPException(401, "Token has expired")` on expiration and `HTTPException(401, "Invalid token")` on malformed or invalid signatures.
- **`get_current_user(credentials: HTTPAuthorizationCredentials = Security(security)) -> dict`**: FastAPI security dependency extracting Bearer token credentials from the HTTP `Authorization` header and returning the decoded user payload.
- **`require_role(*roles: str)`**: Higher-order dependency generator for RBAC. Validates that the authenticated user's role is within the permitted set; raises `HTTPException(403, "Insufficient privileges")` if unauthorized.

---

## 4. Authentication Flow

The diagram below illustrates the client login sequence, token issuance, and subsequent authenticated route verification with role-based authorization.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as FastAPI Router
    participant Auth as jwt_auth
    participant Store as In-Memory USERS

    Note over Client, API: 1. Authentication (Login)
    Client->>API: POST /api/auth/login {username, password}
    API->>Store: Lookup user and validate credentials
    alt Valid Credentials
        API->>Auth: create_token(username, role)
        Auth-->>API: Encoded JWT (24h expiry)
        API-->>Client: 200 OK {access_token, token_type: "bearer"}
    else Invalid Credentials
        API-->>Client: 401 Unauthorized
    end

    Note over Client, API: 2. Authenticated Request with RBAC
    Client->>API: GET /api/v1/protected-endpoint\nHeader: Authorization: Bearer <token>
    API->>Auth: get_current_user(credentials)
    Auth->>Auth: verify_token(token)
    alt Token Valid
        Auth-->>API: Decoded payload {sub, role, exp}
        API->>Auth: require_role("admin", "engineer")
        alt Role Matches Allowed List
            Auth-->>API: Authorized user payload
            API-->>Client: 200 OK (Endpoint response data)
        else Role Mismatch
            Auth-->>Client: 403 Forbidden ("Insufficient privileges")
        end
    else Token Expired / Invalid
        Auth-->>Client: 401 Unauthorized ("Token has expired" / "Invalid token")
    end
```

---

## 5. Role Hierarchy and Permissions

Well-Sight enforces role-based access control across endpoints based on operational responsibility:

| Role | Access Level | Description | Example Permissions |
| :--- | :--- | :--- | :--- |
| **`admin`** | Full / Administrative | System administrators with unrestricted platform access | Manage system configuration, manage users, read/write all well telemetry |
| **`engineer`** | Operational / Write | Drilling and petroleum engineers operating well sites | Submit drilling parameters, run predictive models, update sensor calibrations |
| **`analyst`** | Read / Analytical | Data scientists and domain analysts | Query historical sensor logs, view telemetry dashboards, generate analytical reports |

---

## 6. Demo Credentials

The in-memory user registry (`USERS`) in [`jwt_auth.py`](file:///d:/PROJECTS/well-sight/auth/jwt_auth.py#L13-L17) provides default test accounts:

| Username | Password | Assigned Role | Primary Use Case |
| :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `admin` | Administrative and configuration endpoints |
| `engineer` | `drill2024` | `engineer` | Operations, telemetry ingestion, and simulation tasks |
| `analyst` | `data2024` | `analyst` | Read-only analytics, chart viewing, and report export |

> [!NOTE]
> Demo users are intended for local development and integration testing. Production deployments should replace the in-memory store with an external identity provider or hashed database store.

---

## 7. FastAPI Usage Examples

### 7.1 Defining Protected Routes

```python
from fastapi import FastAPI, Depends, HTTPException, status
from pydantic import BaseModel
from auth.jwt_auth import USERS, create_token, get_current_user, require_role

app = FastAPI(title="Well-Sight API")

class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

# Login endpoint
@app.post("/auth/login", response_model=TokenResponse)
def login(credentials: LoginRequest):
    user = USERS.get(credentials.username)
    if not user or user["password"] != credentials.password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password"
        )
    token = create_token(username=credentials.username, role=user["role"])
    return TokenResponse(access_token=token)

# Protected route accessible to any authenticated user
@app.get("/telemetry/overview")
def get_telemetry_overview(current_user: dict = Depends(get_current_user)):
    return {
        "status": "online",
        "requested_by": current_user["sub"],
        "user_role": current_user["role"]
    }

# Protected route requiring specific roles ('admin' or 'engineer')
@app.post("/well/control/calibrate")
def calibrate_sensors(
    current_user: dict = Depends(require_role("admin", "engineer"))
):
    return {
        "message": "Sensor calibration initiated",
        "operator": current_user["sub"]
    }

# Admin-only management route
@app.delete("/system/reset")
def system_reset(
    current_user: dict = Depends(require_role("admin"))
):
    return {"status": "system reset executed", "admin": current_user["sub"]}
```

### 7.2 Client Request Example (cURL)

```bash
# 1. Obtain JWT Token
curl -X POST "http://localhost:8000/auth/login" \
     -H "Content-Type: application/json" \
     -d '{"username": "engineer", "password": "drill2024"}'

# Response: {"access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...", "token_type": "bearer"}

# 2. Access Protected Route with Bearer Token
curl -X GET "http://localhost:8000/telemetry/overview" \
     -H "Authorization: Bearer <TOKEN_HERE>"
```

---

## 8. Environment Variables

| Variable Name | Default Value | Required | Description |
| :--- | :--- | :--- | :--- |
| `JWT_SECRET_KEY` | `"default-demo-secret-key-1234"` | Optional (Dev) / **Required (Prod)** | Secret key used to sign and verify HMAC-SHA256 JWT tokens. |

> [!WARNING]
> Always configure a cryptographically secure random string for `JWT_SECRET_KEY` in production environments. Never commit production secret keys to version control.
