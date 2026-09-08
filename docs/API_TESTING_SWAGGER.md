# API Testing with Swagger

This guide provides step-by-step instructions for testing and validating the **National Well Intelligence System (NWIS)** FastAPI backend interactively through the Swagger UI and ReDoc interfaces.

---

## 1. How to Start the Backend

Run the FastAPI backend with Uvicorn from the repository root:

```bash
# Ensure virtual environment or dependencies are installed
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
```

When started, the backend initializes the persistent SQLite user database (`data/auth.sqlite3`), seeds the default demo accounts, and mounts the interactive OpenAPI documentation interfaces.

---

## 2. Interactive Documentation URLs

When running locally on port `8000`:

| Interface | URL | Purpose |
|---|---|---|
| **Swagger UI** | `http://localhost:8000/docs` | Interactive API explorer with "Try it out" and "Authorize" |
| **ReDoc** | `http://localhost:8000/redoc` | Clean, production-grade API reference and schema reader |
| **OpenAPI Schema** | `http://localhost:8000/openapi.json` | Raw OpenAPI 3.1 JSON specification |

---

## 3. How to Login and Obtain a JWT Access Token

All protected endpoints require an `Authorization: Bearer <token>` header. You can obtain a valid JWT token directly in Swagger UI:

1. Open `http://localhost:8000/docs` in your browser.
2. Scroll to the **Authentication** section.
3. Click to expand **`POST /auth/login`**.
4. Click the **Try it out** button in the top right of the operation card.
5. In the request body editor, input the credentials for your desired testing role:

```json
{
  "username": "engineer",
  "password": "drill2024"
}
```

6. Click **Execute**.
7. Examine the **Server response** (HTTP 200). You will receive a response body formatted as:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

8. Highlight and **copy** the entire `access_token` string (without quotes).

---

## 4. How to Authorize in Swagger UI

1. Scroll to the very top of the Swagger UI page.
2. Click the green **Authorize** button on the right.
3. An **Available authorizations** modal will appear with `HTTPBearer (http, Bearer)`.
4. In the **Value** text input box, paste the copied `access_token`.
   > **Note**: Swagger UI automatically prepends the `Bearer ` scheme prefix. You only need to paste the raw token string.
5. Click **Authorize**.
6. Click **Close**.
7. You will notice the lock icons next to protected endpoints are now closed/locked, indicating that Swagger UI will automatically attach the `Authorization: Bearer <token>` header to all subsequent requests.

---

## 5. How to Test Protected Endpoints

Once authorized, you can test any protected endpoint:

1. Expand the endpoint (e.g., `GET /auth/me` or `GET /wells/nearby`).
2. Click **Try it out**.
3. Supply any required query parameters (e.g. `lat: 27.48`, `lon: 94.92`, `radius_km: 15`).
4. Click **Execute**.
5. The response header will confirm:
   - `Authorization: Bearer <token>` was sent.
   - `X-Correlation-ID` header returned for distributed tracing.
   - Status code `200 OK`.

---

## 6. How to Test Different RBAC Roles

The system enforces 3 Role-Based Access Control (RBAC) tiers. To test each role's boundary, simply log in as that user, copy the token, and re-authorize in Swagger:

| Demo Username | Demo Password | Role | Allowed Operations | Forbidden Operations |
|---|---|---|---|---|
| `analyst` | `data2024` | **Analyst** | Wells, Geospatial, Search, RAG (`/chat`), ML inference (`/predict_risk`), Alerts read | Simulator controls (`/realtime/*`), Ingest (`/ingest`), User management (`/users*`) |
| `engineer` | `drill2024` | **Engineer** | All Analyst endpoints + Rig simulator (`/realtime/start`, `/realtime/stop`), Document ingestion (`/ingest`), Dismiss alerts (`/alerts/*/dismiss`), Reports (`/reports/generate`) | User management (`/users*`), Audit logs (`/audit/logs`), Metrics (`/metrics`) |
| `admin` | `admin123` | **Admin** | Full system access: User CRUD (`/users`), Password resets, Audit logs (`/audit/logs`), Metrics (`/metrics`), Rig controls, Ingestion | None |

### RBAC Verification Procedure:
- **Analyst executing `GET /users`**: Returns `403 Forbidden` (`{"detail": "Insufficient privileges"}`).
- **Analyst executing `POST /realtime/start`**: Returns `403 Forbidden`.
- **Engineer executing `POST /realtime/start`**: Returns `200 OK` (`{"status": "started"}`).
- **Engineer executing `GET /users`**: Returns `403 Forbidden`.
- **Admin executing `GET /users`**: Returns `200 OK` with array of user objects.

---

## 7. How to Test File Uploads in Swagger UI

The document ingestion pipeline uses `multipart/form-data`:

1. Authorize as an **Engineer** or **Admin**.
2. Scroll to the **Ingestion Pipeline** section and expand **`POST /ingest`**.
3. Click **Try it out**.
4. You will see a file picker input: `file: Choose File`.
5. Select a `.pdf` or `.csv` file from your disk.
6. Click **Execute**.
7. Verification:
   - Status `200 OK`: `{"message": "Document ... received and pipeline started in background.", "doc_id": "<uuid>"}`.
   - You can copy the `doc_id` and test **`GET /pipeline_status/{doc_id}`** to watch processing progress in real time!
   - Negative test: Try uploading an unsupported file type (e.g. `.exe` or `.txt`) -> returns `400 Bad Request`.

---

## 8. How to Test Real-Time Streaming Endpoints

### Server-Sent Events (SSE) in Swagger
1. Authorize as `engineer` or `admin`.
2. Start the simulator: `POST /realtime/start` with `{"well_id": "RIG-01"}` -> `200 OK`.
3. Expand **`GET /sse/realtime`**.
4. Click **Try it out**.
5. Set `max_points` to `5` (this limits the stream to 5 points so Swagger UI finishes cleanly rather than waiting indefinitely).
6. Click **Execute**.
7. Swagger UI will display the event stream formatted as `data: {"data": {...}, "alerts": [...]}\n\n`.

### WebSockets (`/ws/realtime`)
FastAPI and OpenAPI represent HTTP endpoints in Swagger UI; WebSockets use a bidirectional persistent connection.
To test `/ws/realtime`, use an external WebSocket client:

**Using Python**:
```python
import asyncio, websockets, json

async def test_ws():
    token = "<YOUR_JWT_TOKEN>"
    uri = f"ws://localhost:8000/ws/realtime?token={token}"
    async with websockets.connect(uri) as ws:
        for _ in range(3):
            msg = await ws.recv()
            print("Received:", json.loads(msg))

asyncio.run(test_ws())
```

**Using Postman or wscat**:
```bash
wscat -c "ws://localhost:8000/ws/realtime?token=<YOUR_JWT_TOKEN>"
```

You can view the full protocol specification in Swagger by calling **`GET /ws/realtime/info`**.

---

## 9. How to Test Rate Limiting

Sensitive endpoints are protected by an in-memory sliding window rate limiter:
- `POST /auth/login`: Limited to **10 requests/minute**.
- `POST /ingest`: Limited to **15 requests/minute**.
- `POST /assess_location`, `/chat`, `/reports/generate`: Limited to **30 requests/minute**.

### Verification:
1. In Swagger UI, execute `POST /auth/login` repeatedly with invalid credentials more than 10 times within 60 seconds.
2. On the 11th request, Swagger UI will receive:
   - HTTP Status: `429 Too Many Requests`.
   - Response Body: `{"detail": "Rate limit exceeded. Try again in X seconds."}`.
   - Response Header: `Retry-After: <seconds>`.

---

## 10. How to Disable API Docs in Production

In hardened production deployments, public interactive API documentation should typically be disabled to prevent exploratory attacks and schema enumeration.

The NWIS backend supports the `ENABLE_API_DOCS` environment variable:

```bash
# Production configuration (disables /docs, /redoc, and /openapi.json)
export ENABLE_API_DOCS=false
uvicorn api.main:app --host 0.0.0.0 --port 8000
```

When set to `false`, `0`, or `no`:
- `GET /docs` returns `404 Not Found`.
- `GET /redoc` returns `404 Not Found`.
- `GET /openapi.json` returns `404 Not Found`.
- All API functionality, JWT authentication, and endpoints continue to operate normally.

