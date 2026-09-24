from fastapi import FastAPI, File, UploadFile, BackgroundTasks, HTTPException, WebSocket, WebSocketDisconnect, Depends, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import asyncio
import json as json_module
import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / '.env')
import shutil
import time
from uuid import uuid4
from typing import List, Optional, Dict, Any, Union
import logging
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

# Import our modules
from ingestion.router import process_document
from extraction.llm_extract import process_raw_json
from graph.loader import load_well_to_graph
from graph.offset_edges import compute_offset_edges
from search.faiss_index import FAISSIndex, build_index_from_structured
from search.hybrid_retriever import HybridRetriever
from search.models import RAGSearchRequest, RAGSearchResponse, IngestValidateResponse
from extraction.ddr_extractor import extract_and_validate_ddr
from recommendation import (
    RecommendationRequest,
    RecommendationResponse,
    get_recommendation_engine,
)
from geo.map_view import (generate_offset_map, get_nearby_well_ids,
                          compute_offset_stats, validate_location)
from ml.train_rf import predict_risk, FEATURE_COLUMNS
from ml.build_features import build_feature_table
from ml.ensemble import predict_ensemble
from reports.pdf_generator import generate_assessment_report
from auth.jwt_auth import create_token, verify_token, get_current_user, require_role
from auth.database import (
    authenticate_user, init_db, list_users, get_user_by_id,
    get_user_by_username, create_user, update_user, update_password,
    delete_user, sanitize_user, verify_password,
)
from auth.models import UserCreate, UserUpdate, PasswordChangeRequest, UserResponse
from auth.seed import seed_demo_users
from auth.audit import init_audit_db, log_audit_event, get_audit_logs
from api.rate_limiter import RateLimiter
from api.metrics import record_request, get_metrics_summary, record_ws_clients
from utils.llm_client import client, MODEL
from realtime.simulator import DrillingSimulator
from realtime.alert_engine import AlertEngine
from fastapi.middleware.cors import CORSMiddleware
from api.job_store import JobStore
from similarity.models import (
    ActiveWell,
    SimilarityRequest,
    SimilarityResponse,
    SimilarityResult,
)
from similarity.similarity_engine import (
    rank_similar_wells,
    compute_well_similarity,
    normalize_weights,
)
from ml.lithology import predict_lithology
from realtime.feature_engine import RollingFeatureEngine
from realtime.sources import VolveTelemetrySource
from ml.anomaly.isolation_forest import DrillingAnomalyDetector
from ml.lost_circulation import get_loss_classifier, LostCirculationClassifier, LossPredictionResult
from ml.kick import get_kick_detector, KickDetector, KickPredictionResult
from ml.stuck_pipe import get_stuck_pipe_engine, StuckPipeRiskEngine, StuckPipeRiskResult
from ml.pressure import get_pressure_engine, PressureEngine, PressurePredictionResult, PressureProfile
from ml.explainability import SHAPExplainer, FeatureExplanation
from risk import get_central_risk_engine, CentralRiskEngine, CentralRiskResult, DepthCorridorResult
from demo import (
    SIHDemoStateMachine,
    DemoStateEnum,
    DemoStateResponse,
    get_demo_state_machine,
    reset_demo_state_machine,
)
import re


BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_log_level = os.environ.get("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, _log_level, logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%SZ",
)
MAX_UPLOAD_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "100")) * 1024 * 1024
ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".csv"}

ENABLE_API_DOCS = os.environ.get("ENABLE_API_DOCS", "true").strip().lower() in ("true", "1", "yes")

OPENAPI_TAGS = [
    {
        "name": "Authentication",
        "description": "User login, JWT token generation, and current authenticated identity inspection (`/auth/me`). Obtain a Bearer token here to authenticate all protected endpoints via the 'Authorize' button in Swagger.",
    },
    {
        "name": "System Health",
        "description": "Public liveness probe (`/health`), deep readiness check (`/ready`), and root API info (`/`).",
    },
    {
        "name": "Wells & Geospatial",
        "description": "Geospatial offset well discovery, marker exploration, well trajectories, pre-drill location risk assessment, and well correlation.",
    },
    {
        "name": "Knowledge & RAG",
        "description": "Vector semantic search over the drilling knowledge base (FAISS index) and LLM-assisted conversational Q&A with prompt-injection defense.",
    },
    {
        "name": "Machine Learning",
        "description": "Random Forest and ensemble risk prediction for drilling hazards (kicks, lost circulation, stuck pipe) and feature importances.",
    },
    {
        "name": "Realtime Operations",
        "description": "Drilling rig telemetry simulator lifecycle (`/realtime/start`, `/realtime/stop`), telemetry snapshots, and streaming via SSE (`/sse/realtime`) and WebSocket (`/ws/realtime`).",
    },
    {
        "name": "Alerts",
        "description": "Real-time hazard detection alerts (kicks, losses, stuck pipe), historical alert log, and engineer dismissal actions.",
    },
    {
        "name": "Ingestion Pipeline",
        "description": "Multi-format drilling document ingestion (PDF, CSV), OCR parsing, LLM entity extraction, and asynchronous status tracking.",
    },
    {
        "name": "Reports & Analytics",
        "description": "Automated pre-drill hazard assessment report generation in downloadable PDF format.",
    },
    {
        "name": "User Management",
        "description": "Admin-only user provisioning, role assignments (`admin`, `engineer`, `analyst`), account enable/disable, self-service password changes, and account deletion.",
    },
    {
        "name": "Audit & Observability",
        "description": "Tamper-evident audit trail query endpoint and operational system performance telemetry metrics.",
    },
    {
        "name": "Hazard & Risk",
        "description": "Specialized drilling hazard prediction (lost circulation, kicks, stuck pipe), formation pressure windows, SHAP explanations, and ahead-of-bit corridor risk.",
    },
    {
        "name": "Recommendations & Mitigation",
        "description": "Grounded operational guidance synthesizing empirical offset well evidence (HISTORICAL_DDR) with deterministic API RP 59 / IADC engineering rules (ENGINEERING_RULE).",
    },
    {
        "name": "SIH Presentation & Jury Demo",
        "description": "Deterministic 10-state demo workflow engine and decision-support simulation for SIH 2026 jury presentations.",
    },
]

app = FastAPI(
    title="National Well Intelligence System (NWIS) API",
    description="""
# National Well Intelligence System (NWIS) API

Welcome to the interactive OpenAPI documentation for the **National Well Intelligence System (NWIS)** backend.

## Interactive Swagger Testing Workflow

1. **Obtain Token**: Send a `POST` request to `/auth/login` under the **Authentication** tag with demo credentials:
   - **Admin**: `admin` / `admin123`
   - **Engineer**: `engineer` / `drill2024`
   - **Analyst**: `analyst` / `data2024`

2. **Copy Token**: Copy the `access_token` string from the JSON response.
3. **Authorize**: Click the green **Authorize** button at the top right of this Swagger UI page.
4. **Enter Token**: Paste the token into the `Value` field (Swagger UI will automatically prefix `Bearer `).
5. **Execute**: Test any protected endpoint interactively!

## Role-Based Access Control (RBAC)
- **Public**: `/`, `/health`, `/ready`, `/auth/login`
- **Authenticated (Any Role)**: Geospatial well queries, FAISS knowledge search, RAG chat, ML risk inference, alerts history, and telemetry snapshots.
- **Engineer or Admin**: `/ingest` (document ingestion), `/realtime/start` & `/realtime/stop`, `/alerts/{alert_id}/dismiss`, `/reports/generate`.
- **Admin Only**: `/users` (CRUD, role changes, account lockouts), `/audit/logs`, `/metrics`.

## Streaming & Real-Time Endpoints
- **SSE**: `GET /sse/realtime?max_points=5` supports interactive testing directly in Swagger!
- **WebSocket**: Connect to `ws://<host>:<port>/ws/realtime?token=<JWT>` or pass `Authorization: Bearer <JWT>` in headers.
""",
    version="1.0.0",
    docs_url="/docs" if ENABLE_API_DOCS else None,
    redoc_url="/redoc" if ENABLE_API_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_API_DOCS else None,
    openapi_tags=OPENAPI_TAGS,
    swagger_ui_parameters={
        "persistAuthorization": True,
        "displayRequestDuration": True,
        "filter": True,
    },
)


# ── CORS Hardening (Stage 11) ────────────────────────────────────────────────
def _get_cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ALLOWED_ORIGINS", "")
    if raw.strip():
        return [origin.strip() for origin in raw.split(",") if origin.strip()]
    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:3002",
        "http://127.0.0.1:3002",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:8501",
        "http://127.0.0.1:8501",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Security Headers & Observability Middleware (Stages 10 & 12) ─────────────
@app.middleware("http")
async def security_and_observability_middleware(request: Request, call_next):
    start_time = time.time()
    correlation_id = request.headers.get("x-correlation-id") or uuid4().hex
    request.state.correlation_id = correlation_id

    response = await call_next(request)
    duration = time.time() - start_time

    # Record metrics
    record_request(response.status_code, duration)

    # Attach security headers
    response.headers["X-Correlation-ID"] = correlation_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if os.environ.get("ENFORCE_HSTS", "false").lower() in ("true", "1", "yes"):
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    return response

# Rate limiters (Stage 7)
limiter_login = RateLimiter("RATE_LIMIT_LOGIN", default_limit="10/minute")
limiter_expensive = RateLimiter("RATE_LIMIT_EXPENSIVE", default_limit="30/minute")
limiter_ingest = RateLimiter("RATE_LIMIT_INGEST", default_limit="15/minute")
limiter_admin = RateLimiter("RATE_LIMIT_ADMIN", default_limit="30/minute")

pipeline_status: dict[str, dict] = {}
job_store = JobStore(os.environ.get("PIPELINE_STATUS_DB", os.path.join(BASE_DIR, "data", "pipeline_status.sqlite3")))


@app.on_event("startup")
def _init_auth():
    """Initialize authentication database, seed demo users, and init audit log."""
    init_db()
    seed_demo_users()
    init_audit_db()


@app.on_event("startup")
def _preload_models():
    """Pre-load ML models at startup to avoid cold-start latency on first request."""
    try:
        global _anomaly_detector
        _anomaly_detector = DrillingAnomalyDetector.load_or_train()
        logger.info("Anomaly detector pre-loaded: version=%s", getattr(_anomaly_detector, 'model_version', 'unknown'))
    except Exception as exc:
        logger.warning("Anomaly detector pre-load failed (will retry on first request): %s", exc)
    try:
        if '_connection_manager' in globals() and _connection_manager is not None:
            _connection_manager.start_heartbeat()
    except Exception:
        pass


def set_pipeline_status(doc_id: str, status: dict) -> None:
    """Update cache and durable status together."""
    persisted = job_store.set(doc_id, status)
    pipeline_status[doc_id] = persisted

# Initialize search index and hybrid retriever (graceful cold-start)
search_index = FAISSIndex()
search_index.load()
hybrid_retriever = HybridRetriever(faiss_index=search_index)

# ── Pydantic models ─────────────────────────────────────────────────────────

from pydantic import BaseModel, validator

class RAGQuery(BaseModel):
    query: str
    lat: Optional[float] = None
    lon: Optional[float] = None
    radius_km: Optional[float] = None
    explain_with_llm: bool = False

class RiskQuery(BaseModel):
    total_depth: float
    num_offset_wells: int
    num_offset_kicks: int
    num_offset_losses: int
    avg_offset_npt: float

class LocationQuery(BaseModel):
    lat: float
    lon: float
    radius_km: float = 10.0
    total_depth: float = 3000.0
    target_formation: Optional[str] = None
    planned_mud_weight_ppg: Optional[float] = None
    well_trajectory: Optional[str] = None          # vertical/directional/horizontal/ERD
    num_casing_strings: Optional[int] = None

    @validator('lat')
    def validate_lat(cls, v):
        if not -90 <= v <= 90:
            raise ValueError('Latitude must be between -90 and 90')
        return v

    @validator('lon')
    def validate_lon(cls, v):
        if not -180 <= v <= 180:
            raise ValueError('Longitude must be between -180 and 180')
        return v


class LithologyPredictionRequest(BaseModel):
    depth_m: Optional[float] = 1500.0
    gr: float
    rhob: float
    nphi: float
    rdep: float
    dtc: Optional[float] = None
    cali: Optional[float] = None
    pef: Optional[float] = None


class LithologyPredictionResponse(BaseModel):
    predicted_lithology: str
    confidence: float
    probabilities: dict[str, float]
    model_type: str


# ── Background pipeline ─────────────────────────────────────────────────────

def pipeline_task(file_path: str, doc_id: str):
    """Background task to run full ingestion pipeline on a new document."""
    logger.info("[Pipeline] Starting for %s", file_path)
    set_pipeline_status(doc_id, {"status": "processing", "stage": "Parsing Document", "progress": 0.1})
    structured_dir = os.path.join(BASE_DIR, "data", "structured")

    try:
        raw_res = process_document(file_path)
    except Exception as e:
        logger.error("[Pipeline] FAILED at ingestion stage: %s", e)
        set_pipeline_status(doc_id, {"status": "error", "stage": "Parsing Document", "error": f"Ingestion stage failed: {e}", "progress": 0.0})
        return
    if not raw_res:
        logger.error("[Pipeline] FAILED: process_document returned None.")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Parsing Document", "error": "process_document returned None.", "progress": 0.0})
        return

    raw_path = os.path.join(
        BASE_DIR, "data", "structured", f"{raw_res['doc_id']}_raw.json")

    set_pipeline_status(doc_id, {"status": "extracting", "stage": "LLM Data Extraction", "progress": 0.3})
    try:
        struct_res = process_raw_json(raw_path, output_dir=structured_dir)
    except Exception as e:
        logger.error("[Pipeline] FAILED at LLM extraction stage: %s", e)
        set_pipeline_status(doc_id, {"status": "error", "stage": "LLM Data Extraction", "error": f"LLM extraction failed: {e}", "progress": 0.3})
        return
    if not struct_res:
        logger.error("[Pipeline] FAILED: LLM extraction returned None.")
        set_pipeline_status(doc_id, {"status": "error", "stage": "LLM Data Extraction", "error": "LLM extraction returned None.", "progress": 0.3})
        return

    set_pipeline_status(doc_id, {"status": "loading", "stage": "Loading to Graph DB", "progress": 0.5})
    try:
        load_well_to_graph(struct_res)
    except Exception as e:
        logger.error("[Pipeline] FAILED at graph loading stage: %s", e)
        set_pipeline_status(doc_id, {"status": "error", "stage": "Loading to Graph DB", "error": f"Graph loading failed: {e}", "progress": 0.5})
        return

    try:
        compute_offset_edges()
    except Exception as e:
        logger.error("[Pipeline] FAILED at offset edges stage: %s", e)

    set_pipeline_status(doc_id, {"status": "indexing", "stage": "Updating Vector Index", "progress": 0.7})
    try:
        build_index_from_structured(directory=structured_dir)
        search_index.load()
    except Exception as e:
        logger.error("[Pipeline] FAILED at FAISS index stage: %s", e)
        set_pipeline_status(doc_id, {"status": "error", "stage": "Updating Vector Index", "error": f"FAISS indexing failed: {e}", "progress": 0.7})
        return

    set_pipeline_status(doc_id, {"status": "training", "stage": "Training Risk Model", "progress": 0.9})
    try:
        build_feature_table()
        from ml.ensemble import train_ensemble
        train_ensemble()
    except Exception as e:
        logger.error("[Pipeline] FAILED at ML training stage: %s", e)
        set_pipeline_status(doc_id, {"status": "error", "stage": "Training Risk Model", "error": f"ML training failed: {e}", "progress": 0.9})
        return

    set_pipeline_status(doc_id, {"status": "done", "stage": "Pipeline Complete", "progress": 1.0})
    logger.info("[Pipeline] Finished for %s", file_path)


# ── Standard OpenAPI Response Schemas ────────────────────────────────────────

COMMON_AUTH_RESPONSES = {
    401: {"description": "Unauthorized: Missing, invalid, or expired Bearer token"},
    429: {"description": "Too Many Requests: Rate limit exceeded"},
}

RBAC_ENGINEER_RESPONSES = {
    401: {"description": "Unauthorized: Missing, invalid, or expired Bearer token"},
    403: {"description": "Forbidden: Requires Engineer or Admin role"},
    429: {"description": "Too Many Requests: Rate limit exceeded"},
}

RBAC_ADMIN_RESPONSES = {
    401: {"description": "Unauthorized: Missing, invalid, or expired Bearer token"},
    403: {"description": "Forbidden: Requires Admin role"},
    429: {"description": "Too Many Requests: Rate limit exceeded"},
}

# ── Endpoints ────────────────────────────────────────────────────────────────

@app.get(
    "/",
    tags=["System Health"],
    summary="API Root Information",
    description="Public endpoint. Returns operational status and API information.",
    responses={200: {"description": "API status returned"}},
)
def read_root():
    return {"status": "NWIS API is running. Please interact via the Streamlit frontend."}


@app.get(
    "/health",
    tags=["System Health"],
    summary="Liveness Probe",
    description="Public endpoint. Fast liveness check that does not touch databases, models, or external services. Always returns 200 OK when process is alive.",
    responses={200: {"description": "Service is alive"}},
)
def health_check():
    """Liveness endpoint that never requires Neo4j, LLM, or model files."""
    return {"status": "ok", "service": "nwis-api"}


@app.get(
    "/ready",
    tags=["System Health"],
    summary="Readiness Probe",
    description="Public endpoint. Validates essential subsystem readiness (user store, vector index, Neo4j connectivity). Returns 200 if ready or degraded, 503 if critical authentication user store is unavailable.",
    responses={
        200: {"description": "Service is ready or operating in degraded mode"},
        503: {"description": "Service is unready: critical databases unavailable"},
    },
)
def readiness_check():

    """Readiness probe checking user store, vector index, and Neo4j status.
    Returns 200 if ready/degraded, 503 if critical authentication user store is unavailable.
    """
    user_store_ready = False
    try:
        from auth.database import get_connection
        conn = get_connection()
        conn.execute("SELECT 1 FROM users LIMIT 1")
        user_store_ready = True
    except Exception:
        user_store_ready = False

    if not user_store_ready:
        raise HTTPException(
            status_code=503,
            detail={
                "status": "unready",
                "reason": "User store database unavailable",
                "checks": {
                    "user_store": "unavailable",
                    "vector_index": "unknown",
                    "neo4j": "unknown",
                },
            },
        )

    index_ready = bool(search_index.metadata) and search_index.index.ntotal > 0

    neo4j_status = "deferred_until_query"
    neo4j_uri = os.environ.get("NEO4J_URI")
    if neo4j_uri:
        try:
            from graph.loader import get_driver
            driver = get_driver()
            with driver.session() as s:
                s.run("RETURN 1").consume()
            driver.close()
            neo4j_status = "connected"
        except Exception as exc:
            neo4j_status = f"unreachable ({str(exc)[:60]})"

    return {
        "status": "ready" if index_ready else "degraded",
        "checks": {
            "user_store": "ready",
            "vector_index": "ready" if index_ready else "not_loaded",
            "neo4j": neo4j_status,
            "llm": "deferred_until_extraction_or_chat",
        },
    }

@app.get(
    "/pipeline_status/{doc_id}",
    tags=["Ingestion Pipeline"],
    summary="Check Document Ingestion Status",
    description="Authenticated endpoint. Returns the current processing stage and progress (0.0 to 1.0) for a background ingestion task.",
    responses={
        **COMMON_AUTH_RESPONSES,
        200: {"description": "Pipeline status returned"},
        404: {"description": "Status not found for given document ID"},
    },
)
def get_pipeline_status(doc_id: str, _user: dict = Depends(get_current_user)):
    status = pipeline_status.get(doc_id) or job_store.get(doc_id)
    if status is None:
        raise HTTPException(status_code=404, detail="Status not found for given document")
    pipeline_status[doc_id] = status
    return status

@app.post(
    "/ingest",
    tags=["Ingestion Pipeline"],
    summary="Upload and Ingest Document [Engineer/Admin]",
    description="Role: Engineer or Admin required. Upload a drilling document (PDF or CSV) for asynchronous OCR, LLM extraction, and knowledge graph loading.",
    responses={
        **RBAC_ENGINEER_RESPONSES,
        200: {"description": "Document received and pipeline queued in background"},
        400: {"description": "Invalid filename or unsupported extension (only .pdf, .csv)"},
        413: {"description": "Payload Too Large: File exceeds upload size limit"},
    },
)
async def ingest_document(background_tasks: BackgroundTasks,
                          file: UploadFile = File(...),
                          _rate_limit: None = Depends(limiter_ingest),
                          _user: dict = Depends(require_role("admin", "engineer"))):
    raw_name = Path(file.filename or "").name
    original_name = re.sub(r"[^\w\-. ]", "_", raw_name).strip()
    if not original_name:
        raise HTTPException(status_code=400, detail="Invalid filename")

    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Only PDF and CSV files are supported")

    uploads_dir = os.path.join(BASE_DIR, "data", "raw_uploads")
    os.makedirs(uploads_dir, exist_ok=True)
    doc_id = uuid4().hex
    file_path = os.path.join(uploads_dir, f"{doc_id}{extension}")
    bytes_written = 0
    try:
        with open(file_path, "wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                bytes_written += len(chunk)
                if bytes_written > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail=f"File exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit")
                buffer.write(chunk)
    except HTTPException:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise
    except Exception as exc:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Could not save upload: {exc}")

    set_pipeline_status(doc_id, {"status": "pending", "stage": "Queued", "filename": original_name, "progress": 0.0})
    log_audit_event(
        action="document_ingest",
        resource="document",
        user=_user,
        resource_id=doc_id,
        method="POST",
        endpoint="/ingest",
        status="success",
        details={"filename": original_name, "bytes": bytes_written},
    )
    background_tasks.add_task(pipeline_task, file_path, doc_id)
    return {
        "message": f"Document {original_name} received and pipeline started in background.",
        "doc_id": doc_id
    }


@app.get(
    "/ingestion/history",
    tags=["Ingestion Pipeline"],
    summary="List Ingestion Job History",
    description="Authenticated endpoint. Returns the most recent pipeline job records.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_ingestion_history(limit: int = 20, _user: dict = Depends(get_current_user)):
    """Returns the most recent pipeline job records for display in the UI."""
    jobs = job_store.list_recent(limit)
    return {"history": jobs}


@app.post(
    "/ingest/validate",
    tags=["Ingestion Pipeline"],
    summary="Validate & Preview DDR Document Extraction",
    description="Preview mode endpoint. Accepts an uploaded document or text payload, extracts structured entities and events, computes confidence scores, and returns validation warnings without persisting to the database.",
    responses=COMMON_AUTH_RESPONSES,
    response_model=IngestValidateResponse,
)
async def validate_ingestion_endpoint(
    request: Request,
    file: Optional[UploadFile] = File(None),
    _user: dict = Depends(get_current_user),
):
    content_type = request.headers.get("content-type", "").lower()
    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception:
            body = {}
        raw_text = body.get("raw_text") or body.get("text") or ""
        filename = body.get("filename", "payload.txt")
        if not raw_text:
            raise HTTPException(status_code=400, detail="raw_text cannot be empty in JSON payload.")
        return extract_and_validate_ddr(raw_text, filename=filename, is_file=False)

    if file:
        filename = file.filename or "uploaded_document"
        contents = await file.read()
        try:
            text = contents.decode("utf-8")
            return extract_and_validate_ddr(text, filename=filename, is_file=False)
        except UnicodeDecodeError:
            temp_path = os.path.join(BASE_DIR, "data", "raw_uploads", f"preview_{uuid4().hex}_{filename}")
            os.makedirs(os.path.dirname(temp_path), exist_ok=True)
            with open(temp_path, "wb") as f:
                f.write(contents)
            try:
                return extract_and_validate_ddr(temp_path, filename=filename, is_file=True)
            finally:
                if os.path.exists(temp_path):
                    try:
                        os.remove(temp_path)
                    except Exception:
                        pass

    raise HTTPException(status_code=400, detail="Either a file upload or JSON payload with 'raw_text' is required.")


@app.get(
    "/wells/active/list",
    tags=["Wells & Geospatial"],
    summary="List Active and Offset Wells for Selection",
    description="Authenticated endpoint. Returns all registered wells with spatial coordinates, basin, field, and status for the active well selector.",
    responses=COMMON_AUTH_RESPONSES,
)
def list_active_wells(_user: dict = Depends(get_current_user)):
    from graph.loader import get_driver
    from data_foundation.master_schema import load_wells_master
    
    wells = []
    driver = None
    try:
        driver = get_driver()
        with driver.session() as session:
            query = """
            MATCH (w:Well)
            WHERE w.lat IS NOT NULL AND w.lon IS NOT NULL
            RETURN w.well_id AS well_id, w.name AS name, w.lat AS lat, w.lon AS lon,
                   COALESCE(w.basin, '') AS basin, COALESCE(w.field, w.field_name, '') AS field,
                   COALESCE(w.status, 'historical') AS status,
                   w.total_depth_m AS total_depth_m, w.wellbore_trajectory AS wellbore_trajectory
            ORDER BY w.name
            """
            result = session.run(query)
            for r in result:
                wells.append(r.data())
    except Exception:
        pass
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    if not wells:
        df = load_wells_master()
        if not df.empty:
            for _, row in df.iterrows():
                lat_val = row.get("latitude")
                lon_val = row.get("longitude")
                if pd.notna(lat_val) and pd.notna(lon_val):
                    wells.append({
                        "well_id": str(row.get("well_id")),
                        "name": str(row.get("well_name") or row.get("well_id")),
                        "lat": float(lat_val),
                        "lon": float(lon_val),
                        "basin": str(row.get("basin", "")),
                        "field": str(row.get("field_name", "")),
                        "status": str(row.get("status", "historical")),
                        "total_depth_m": float(row["total_depth_m"]) if pd.notna(row.get("total_depth_m")) else None,
                        "wellbore_trajectory": str(row.get("wellbore_trajectory", "")) if pd.notna(row.get("wellbore_trajectory")) else None,
                    })
    return wells


@app.get(
    "/wells/nearby",
    tags=["Wells & Geospatial"],
    summary="Find Nearby Wells",
    description="Authenticated endpoint. Computes spatial proximity and returns offset wells within the specified radius (km) along with an interactive Folium map HTML.",
    responses={
        **COMMON_AUTH_RESPONSES,
        422: {"description": "Validation Error: Coordinates or radius out of valid range"},
    },
)
def get_nearby_wells(
    lat: float = 27.4728,
    lon: float = 94.912,
    radius_km: float = 10.0,
    reference_well_id: Optional[str] = None,
    _user: dict = Depends(get_current_user),
):
    if reference_well_id:
        try:
            ref_well = get_well_by_id(reference_well_id, _user=_user)
            if ref_well.get("lat") is not None and ref_well.get("lon") is not None:
                lat = float(ref_well["lat"])
                lon = float(ref_well["lon"])
        except Exception:
            pass
    try:
        validate_location(lat, lon, radius_km)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    m, wells = generate_offset_map(lat, lon, radius_km)
    return {"wells": wells, "map_html": m.get_root().render()}


@app.get(
    "/wells/correlation",
    tags=["Wells & Geospatial"],
    summary="Depth-Formation Well Correlation",
    description="Authenticated endpoint. Correlates multiple wells by formation markers, event depths, casing programs, and mud weight profiles.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_well_correlation(lat: float, lon: float, radius_km: float = 10.0, _user: dict = Depends(get_current_user)):
    """Returns depth-aligned formation and event data for nearby wells,
    enabling side-by-side wellbore comparison.

    Response includes per-well:
    - Formation columns with lithology and depth ranges
    - Event markers positioned by depth
    - Casing program
    - Mud weight profile
    """
    from graph.loader import get_driver
    driver = None
    wells = []

    radius_m = radius_km * 1000.0
    query = """
    WITH point({latitude: $lat, longitude: $lon}) AS target_point
    MATCH (w:Well)
    WHERE w.lat IS NOT NULL AND w.lon IS NOT NULL
      AND point.distance(point({latitude: w.lat, longitude: w.lon}), target_point) <= $radius_m
    OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
    OPTIONAL MATCH (w)-[:PENETRATES]->(f:Formation)
    OPTIONAL MATCH (w)-[:HAS_CASING]->(c:Casing)
    WITH w, target_point,
         collect(DISTINCT {
           type: e.type, depth_m: e.depth_m, npt_hours: e.npt_hours,
           description: e.description, mud_weight_ppg: e.mud_weight_ppg
         }) AS events,
         collect(DISTINCT {
           name: f.name, lithology: f.lithology,
           top_depth_m: f.top_depth_m, base_depth_m: f.base_depth_m
         }) AS formations,
         collect(DISTINCT {
           type: c.casing_type, depth_m: c.setting_depth_m, size_in: c.size_inches
         }) AS casings
    RETURN w.well_id AS well_id, w.name AS name,
           w.lat AS lat, w.lon AS lon,
           w.total_depth_m AS total_depth_m,
           events, formations, casings
    ORDER BY point.distance(
        point({latitude: w.lat, longitude: w.lon}), target_point)
    """

    try:
        driver = get_driver()
        with driver.session() as session:
            result = session.run(query, lat=lat, lon=lon, radius_m=radius_m)
            for r in result:
                well_data = r.data()
                well_data["formations"] = sorted(
                    [f for f in well_data["formations"] if f.get("name")],
                    key=lambda f: f.get("top_depth_m", 0) or 0
                )
                well_data["events"] = sorted(
                    [e for e in well_data["events"] if e.get("type")],
                    key=lambda e: e.get("depth_m", 0) or 0
                )
                well_data["casings"] = sorted(
                    [c for c in well_data["casings"] if c.get("type")],
                    key=lambda c: c.get("depth_m", 0) or 0
                )
                wells.append(well_data)
    except Exception as e:
        logger.warning(f"Neo4j correlation query failed, falling back to local wells: {e}")
        from graph.offset_edges import haversine
        wells = []
        structured_dir = os.path.join(BASE_DIR, "data", "structured")
        if os.path.exists(structured_dir):
            for fname in os.listdir(structured_dir):
                if fname.endswith("_structured.json"):
                    try:
                        with open(os.path.join(structured_dir, fname), "r", encoding="utf-8") as fp:
                            wd = json_module.load(fp)
                        w_lat = wd.get("latitude") if wd.get("latitude") is not None else wd.get("lat")
                        w_lon = wd.get("longitude") if wd.get("longitude") is not None else wd.get("lon")
                        if w_lat is None or w_lon is None:
                            continue
                        dist_km = haversine(lat, lon, float(w_lat), float(w_lon))
                        if dist_km <= radius_km:
                            wells.append({
                                "well_id": wd.get("well_id"),
                                "name": wd.get("well_name") or wd.get("well_id"),
                                "lat": float(w_lat),
                                "lon": float(w_lon),
                                "total_depth_m": float(wd.get("total_depth_m") or 0.0),
                                "formations": sorted(
                                    [
                                        {
                                            "name": f.get("name", "Unknown"),
                                            "lithology": f.get("lithology", ""),
                                            "top_depth_m": float(f.get("top_depth_m") or 0.0),
                                            "base_depth_m": float(f.get("base_depth_m") or 0.0),
                                        }
                                        for f in wd.get("formations", []) if f.get("name")
                                    ],
                                    key=lambda f: f.get("top_depth_m", 0) or 0
                                ),
                                "events": sorted(
                                    [
                                        {
                                            "type": e.get("event_type") or e.get("type", "other"),
                                            "depth_m": float(e.get("depth_m") or 0.0),
                                            "npt_hours": float(e.get("npt_hours") or 0.0),
                                            "description": e.get("description", ""),
                                            "mud_weight_ppg": float(e.get("mud_weight_ppg") or 0.0),
                                        }
                                        for e in wd.get("drilling_events", [])
                                    ],
                                    key=lambda e: e.get("depth_m", 0) or 0
                                ),
                                "casings": sorted(
                                    [
                                        {
                                            "type": c.get("casing_type", "Casing"),
                                            "depth_m": float(c.get("setting_depth_m") or 0.0),
                                            "size_in": float(c.get("size_inches") or 0.0),
                                        }
                                        for c in wd.get("casing_program", [])
                                    ],
                                    key=lambda c: c.get("depth_m", 0) or 0
                                ),
                            })
                    except Exception:
                        continue
            wells.sort(key=lambda w: haversine(lat, lon, w["lat"], w["lon"]))
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    # Compute maximum depth for alignment
    max_depth = max((w.get("total_depth_m") or 0 for w in wells), default=3000)

    return {
        "wells": wells,
        "max_depth_m": max_depth,
        "well_count": len(wells),
    }


def _generate_drilling_parameters(well_id: str, total_depth_m: float, formations: list, step_m: float = 25.0) -> list[dict]:
    import hashlib
    def pseudo_val(seed: str) -> float:
        h = int(hashlib.md5(seed.encode()).hexdigest()[:8], 16)
        return (h % 1000) / 1000.0

    points = []
    curr_d = 50.0
    while curr_d <= total_depth_m:
        fmt_name = "Surface Formation"
        litho = "sandstone"
        for f in formations:
            top = float(f.get("top_depth_m", 0.0) or 0.0)
            base = float(f.get("base_depth_m", total_depth_m) or total_depth_m)
            if top <= curr_d < base:
                fmt_name = f.get("name", "Unknown")
                litho = (f.get("lithology") or "shale").lower()
                break

        n1 = pseudo_val(f"{well_id}_{curr_d}_1")
        n2 = pseudo_val(f"{well_id}_{curr_d}_2")
        n3 = pseudo_val(f"{well_id}_{curr_d}_3")

        depth_ratio = curr_d / max(100.0, total_depth_m)
        mw = round(8.8 + depth_ratio * 3.5 + (n3 - 0.5) * 0.4, 2)
        spp = round(140.0 + depth_ratio * 80.0 + (n1 - 0.5) * 15.0, 1)
        flow = round(2600.0 - depth_ratio * 500.0 + (n2 - 0.5) * 80.0, 0)

        if "sand" in litho:
            rop = 22.0 + (n1 - 0.5) * 8.0 - depth_ratio * 4.0
            wob = 80.0 + (n2 - 0.5) * 20.0 + depth_ratio * 30.0
            torque = 9.0 + (n3 - 0.5) * 3.0 + depth_ratio * 4.0
            rpm = 125.0 + (n1 - 0.5) * 15.0
        elif "lime" in litho or "carb" in litho:
            rop = 8.5 + (n1 - 0.5) * 3.5 - depth_ratio * 2.0
            wob = 135.0 + (n2 - 0.5) * 25.0 + depth_ratio * 40.0
            torque = 19.0 + (n3 - 0.5) * 5.0 + depth_ratio * 6.0
            rpm = 85.0 + (n1 - 0.5) * 10.0
        elif "clay" in litho or "alluvium" in litho:
            rop = 26.0 + (n1 - 0.5) * 8.0
            wob = 65.0 + (n2 - 0.5) * 15.0
            torque = 8.0 + (n3 - 0.5) * 2.5
            rpm = 135.0 + (n1 - 0.5) * 15.0
        else:  # shale / siltstone
            rop = 13.5 + (n1 - 0.5) * 5.0 - depth_ratio * 3.0
            wob = 105.0 + (n2 - 0.5) * 20.0 + depth_ratio * 35.0
            torque = 16.5 + (n3 - 0.5) * 4.5 + depth_ratio * 5.0
            rpm = 105.0 + (n1 - 0.5) * 15.0

        points.append({
            "depth_m": float(curr_d),
            "rop_m_hr": max(1.5, round(rop, 1)),
            "wob_kn": max(20.0, round(wob, 1)),
            "rpm": max(40.0, round(rpm, 1)),
            "torque_kn_m": max(3.0, round(torque, 1)),
            "flow_rate_lpm": max(1200.0, flow),
            "standpipe_pressure_bar": max(80.0, spp),
            "mud_weight_ppg": mw,
            "formation": fmt_name,
            "lithology": litho.title(),
        })
        curr_d += step_m

    return points


@app.get(
    "/wells/correlation/drilling_parameters",
    tags=["Wells & Geospatial"],
    summary="Correlated Drilling Parameters Depth Profiles",
    description="Authenticated endpoint. Compares continuous mechanical drilling parameters (ROP, WOB, RPM, Torque, Flow Rate, Mud Weight) vs Depth across offset wells.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_correlation_drilling_parameters(
    well_ids: Optional[str] = None,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    radius_km: float = 15.0,
    step_m: float = 50.0,
    _user: dict = Depends(get_current_user),
):
    selected_ids = []
    if well_ids:
        selected_ids = [w.strip() for w in well_ids.split(",") if w.strip()]
    elif lat is not None and lon is not None:
        corr = get_well_correlation(lat=lat, lon=lon, radius_km=radius_km, _user=_user)
        selected_ids = [w["well_id"] for w in corr.get("wells", [])[:5]]
    else:
        selected_ids = ["OIL-UPPER_ASSAM-0001", "OIL-UPPER_ASSAM-0002", "OIL-UPPER_ASSAM-0003"]

    wells_out = []
    for wid in selected_ids:
        wdata = _fetch_well_from_file(wid)
        if not wdata:
            try:
                wdata = get_well_by_id(wid, _user=_user)
            except Exception:
                pass
        if not wdata:
            continue
        td = float(wdata.get("total_depth_m", 3000.0) or 3000.0)
        fmts = wdata.get("formations", [])
        params = _generate_drilling_parameters(wid, td, fmts, step_m=step_m)
        wells_out.append({
            "well_id": wid,
            "well_name": wdata.get("name") or wid,
            "total_depth_m": td,
            "parameters": params,
        })

    return {
        "well_count": len(wells_out),
        "wells": wells_out,
    }


@app.get(
    "/wells/correlation/formation_risks",
    tags=["Wells & Geospatial", "Hazard & Risk"],
    summary="Formation-Specific Risk Scoring & Incident Matrix",
    description="Authenticated endpoint. Aggregates offset drilling hazards (kicks, losses, stuck pipe, NPT) by geological formation with composite risk scoring and mitigation guidance.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_formation_risks(
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    radius_km: float = 15.0,
    well_ids: Optional[str] = None,
    _user: dict = Depends(get_current_user),
):
    wells = []
    if well_ids:
        ids = [w.strip() for w in well_ids.split(",") if w.strip()]
        for wid in ids:
            wdata = _fetch_well_from_file(wid)
            if not wdata:
                try:
                    wdata = get_well_by_id(wid, _user=_user)
                except Exception:
                    pass
            if wdata:
                wells.append(wdata)
    else:
        c_lat = lat if lat is not None else 27.4728
        c_lon = lon if lon is not None else 94.912
        corr = get_well_correlation(lat=c_lat, lon=c_lon, radius_km=radius_km, _user=_user)
        for w in corr.get("wells", []):
            wid = w.get("well_id")
            wdata = _fetch_well_from_file(wid) or w
            wells.append(wdata)

    formation_stats: Dict[str, Dict[str, Any]] = {}

    for w in wells:
        fmts = w.get("formations", [])
        events = w.get("drilling_events", []) or w.get("events", [])
        for f in fmts:
            fname = f.get("name")
            if not fname:
                continue
            if fname not in formation_stats:
                formation_stats[fname] = {
                    "formation_name": fname,
                    "lithology": f.get("lithology") or "Unknown",
                    "wells_penetrated": 0,
                    "top_depths": [],
                    "base_depths": [],
                    "kick_count": 0,
                    "loss_count": 0,
                    "stuck_pipe_count": 0,
                    "total_events": 0,
                    "total_npt_hours": 0.0,
                    "incidents": [],
                }
            st = formation_stats[fname]
            st["wells_penetrated"] += 1
            if f.get("top_depth_m") is not None:
                st["top_depths"].append(float(f["top_depth_m"]))
            if f.get("base_depth_m") is not None:
                st["base_depths"].append(float(f["base_depth_m"]))

            f_top = float(f.get("top_depth_m", 0.0) or 0.0)
            f_base = float(f.get("base_depth_m", 99999.0) or 99999.0)
            for ev in events:
                e_depth = float(ev.get("depth_m", 0.0) or 0.0)
                if f_top <= e_depth <= f_base:
                    e_type = (ev.get("type") or ev.get("event_type") or "").lower()
                    npt = float(ev.get("npt_hours", 0.0) or 0.0)
                    st["total_events"] += 1
                    st["total_npt_hours"] += npt
                    if "kick" in e_type:
                        st["kick_count"] += 1
                    elif "loss" in e_type:
                        st["loss_count"] += 1
                    elif "stuck" in e_type:
                        st["stuck_pipe_count"] += 1
                    st["incidents"].append({
                        "well_id": w.get("well_id"),
                        "well_name": w.get("name") or w.get("well_name"),
                        "type": e_type,
                        "depth_m": e_depth,
                        "npt_hours": npt,
                        "description": ev.get("description", "")
                    })

    default_hazard_guidance = {
        "Shale": {
            "hazard": "Reactive shale swelling, tight hole, mechanical/differential stuck pipe",
            "mitigation": "Maintain potassium/polymer inhibition (KCl > 5%), controlled tripping speeds, avoid overpull > 30 klbs"
        },
        "Sandstone": {
            "hazard": "Differential sticking across permeable zones, high pore pressure kicks",
            "mitigation": "Keep mud cake thin and lubricated, minimize static string time, monitor mud weight window within +/- 0.3 ppg"
        },
        "Limestone": {
            "hazard": "Loss circulation in vugular/fractured zones, sudden fluid loss",
            "mitigation": "Pre-mix 40 bbl LCM pill (CaCO3 + mica), stage pump pressure, run loss detection meters"
        },
        "Clay": {
            "hazard": "Bit balling, borehole enlargement, and pack-offs",
            "mitigation": "Optimize hydraulics and nozzle sizes, add shale inhibitor and polyglycol anti-accretion agents"
        }
    }

    results = []
    for fname, st in formation_stats.items():
        lith = st["lithology"]
        top_avg = round(sum(st["top_depths"]) / len(st["top_depths"]), 1) if st["top_depths"] else 0.0
        base_avg = round(sum(st["base_depths"]) / len(st["base_depths"]), 1) if st["base_depths"] else 0.0
        k = st["kick_count"]
        l = st["loss_count"]
        s = st["stuck_pipe_count"]
        npt = round(st["total_npt_hours"], 1)

        raw_score = k * 28.0 + l * 22.0 + s * 25.0 + min(30.0, npt * 0.8)
        risk_score = round(min(100.0, max(5.0, raw_score)), 1)

        if risk_score >= 70.0:
            level = "Critical"
        elif risk_score >= 45.0:
            level = "High"
        elif risk_score >= 20.0:
            level = "Medium"
        else:
            level = "Low"

        guidance = None
        for k_lith, val in default_hazard_guidance.items():
            if k_lith.lower() in lith.lower():
                guidance = val
                break
        if not guidance:
            guidance = {
                "hazard": "Formation breakdown and mud loss hazards",
                "mitigation": "Standard IADC well control and drill string monitoring"
            }

        results.append({
            "formation_name": fname,
            "lithology": lith,
            "wells_penetrated": st["wells_penetrated"],
            "avg_top_depth_m": top_avg,
            "avg_base_depth_m": base_avg,
            "avg_thickness_m": round(max(0.0, base_avg - top_avg), 1),
            "kick_count": k,
            "loss_count": l,
            "stuck_pipe_count": s,
            "total_events": st["total_events"],
            "total_npt_hours": npt,
            "risk_score": risk_score,
            "risk_level": level,
            "primary_hazard": guidance["hazard"],
            "recommended_mitigation": guidance["mitigation"],
            "incident_samples": st["incidents"][:5]
        })

    results.sort(key=lambda x: x["risk_score"], reverse=True)
    return {
        "total_formations": len(results),
        "formations": results
    }


def _fetch_well_from_file(well_id: str) -> Optional[dict]:
    structured_dir = os.path.join(BASE_DIR, "data", "structured")
    if not os.path.exists(structured_dir):
        return None
    target_filename = f"{well_id}_structured.json".lower()
    found_path = None
    for f in os.listdir(structured_dir):
        if f.lower() == target_filename:
            found_path = os.path.join(structured_dir, f)
            break
    if not found_path:
        clean_id = well_id.replace("-", "").replace("_", "").lower()
        for f in os.listdir(structured_dir):
            if clean_id in f.replace("-", "").replace("_", "").lower():
                found_path = os.path.join(structured_dir, f)
                break
    if found_path and os.path.exists(found_path):
        try:
            with open(found_path, "r", encoding="utf-8") as fp:
                d = json_module.load(fp)
            return {
                "well_id": d.get("well_id", well_id),
                "name": d.get("well_name") or d.get("name") or well_id,
                "field_name": d.get("field_name") or d.get("field", ""),
                "lat": d.get("latitude") if d.get("latitude") is not None else d.get("lat"),
                "lon": d.get("longitude") if d.get("longitude") is not None else d.get("lon"),
                "spud_date": d.get("spud_date", ""),
                "total_depth_m": float(d.get("total_depth_m") or 0.0),
                "wellbore_trajectory": d.get("wellbore_trajectory", ""),
                "rig_type": d.get("rig_type", ""),
                "pore_pressure_ppg": float(d.get("pore_pressure_ppg") or 0.0),
                "fracture_gradient_ppg": float(d.get("fracture_gradient_ppg") or 0.0),
                "drilling_events": [
                    {
                        "type": ev.get("event_type") or ev.get("type", "other"),
                        "depth_m": float(ev.get("depth_m") or 0.0),
                        "description": ev.get("description", ""),
                        "npt_hours": float(ev.get("npt_hours") or 0.0),
                        "mud_weight_ppg": float(ev.get("mud_weight_ppg") or 0.0),
                        "severity": ev.get("severity", "medium"),
                        "mitigation": ev.get("mitigation") or ev.get("remedial_action") or ev.get("lessons_learned", "")
                    }
                    for ev in d.get("drilling_events", [])
                ],
                "formations": sorted(
                    [
                        {
                            "name": f.get("name", "Unknown"),
                            "lithology": f.get("lithology", ""),
                            "top_depth_m": float(f.get("top_depth_m") or 0.0),
                            "base_depth_m": float(f.get("base_depth_m") or 0.0)
                        }
                        for f in d.get("formations", []) if f.get("name")
                    ],
                    key=lambda f: f.get("top_depth_m") or 0
                ),
                "casing_program": sorted(
                    [
                        {
                            "casing_type": c.get("casing_type", "Casing"),
                            "setting_depth_m": float(c.get("setting_depth_m") or 0.0),
                            "size_inches": float(c.get("size_inches") or 0.0)
                        }
                        for c in d.get("casing_program", []) if c.get("casing_type")
                    ],
                    key=lambda c: c.get("setting_depth_m") or 0
                ),
                "equipment": d.get("equipment", []),
            }
        except Exception as e:
            logger.warning(f"Error reading well file {found_path}: {e}")
    return None


@app.get(
    "/wells/{well_id}",
    tags=["Wells & Geospatial"],
    summary="Get Well Details and Trajectory",
    description="Authenticated endpoint. Retrieves a single well's full profile including geological formation tops, casing program, drilling events, and equipment.",
    responses={
        **COMMON_AUTH_RESPONSES,
        404: {"description": "Well ID not found"},
    },
)
def get_well_by_id(well_id: str, _user: dict = Depends(get_current_user)):
    """Retrieve a single well and its related data by well_id."""
    from graph.loader import get_driver
    driver = None
    try:
        driver = get_driver()
        query = """
        MATCH (w:Well {well_id: $well_id})
        OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
        WITH w, collect(DISTINCT {
            type: e.type, depth_m: e.depth_m, description: e.description,
            npt_hours: e.npt_hours, mud_weight_ppg: e.mud_weight_ppg,
            severity: e.severity, mitigation: e.mitigation
        }) AS events
        OPTIONAL MATCH (w)-[pf:PENETRATES]->(f:Formation)
        WITH w, events, collect(DISTINCT {
            name: f.name, lithology: f.lithology,
            top_depth_m: pf.top_depth_m, base_depth_m: pf.base_depth_m
        }) AS formations
        OPTIONAL MATCH (w)-[:HAS_CASING]->(c:Casing)
        WITH w, events, formations, collect(DISTINCT {
            casing_type: c.casing_type, setting_depth_m: c.setting_depth_m,
            size_inches: c.size_inches
        }) AS casing_program
        OPTIONAL MATCH (w)-[:USED]->(eq:Equipment)
        WITH w, events, formations, casing_program,
             collect(DISTINCT eq.name) AS equipment
        RETURN w {.well_id, .name, .field_name, .lat, .lon, .spud_date,
                  .total_depth_m, .wellbore_trajectory, .rig_type,
                  .pore_pressure_ppg, .fracture_gradient_ppg} AS well,
               events, formations, casing_program, equipment
        """
        with driver.session() as session:
            result = session.run(query, well_id=well_id)
            record = result.single()
        if record:
            data = dict(record["well"])
            # Filter out null-only event/formation/casing entries
            data["drilling_events"] = [e for e in record["events"] if e.get("type")]
            data["formations"] = sorted(
                [f for f in record["formations"] if f.get("name")],
                key=lambda f: f.get("top_depth_m") or 0
            )
            data["casing_program"] = sorted(
                [c for c in record["casing_program"] if c.get("casing_type")],
                key=lambda c: c.get("setting_depth_m") or 0
            )
            data["equipment"] = [e for e in record["equipment"] if e]
            return data
    except Exception as e:
        logger.warning(f"Neo4j lookup failed for well '{well_id}', checking local repository: {e}")
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    # Fallback to local structured data
    well_data = _fetch_well_from_file(well_id)
    if well_data:
        return well_data
    raise HTTPException(status_code=404, detail=f"Well '{well_id}' not found")


@app.get(
    "/wells/{well_id}/drilling_parameters",
    tags=["Wells & Geospatial"],
    summary="Get Single Well Drilling Parameter Depth Profile",
    description="Authenticated endpoint. Returns continuous depth-indexed drilling mechanics (ROP, WOB, RPM, Torque, SPP, Flow Rate, Mud Weight) for a well.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_single_well_drilling_parameters(
    well_id: str,
    step_m: float = 25.0,
    _user: dict = Depends(get_current_user),
):
    wdata = _fetch_well_from_file(well_id)
    if not wdata:
        try:
            wdata = get_well_by_id(well_id, _user=_user)
        except Exception:
            raise HTTPException(status_code=404, detail=f"Well '{well_id}' not found")
    td = float(wdata.get("total_depth_m", 3000.0) or 3000.0)
    fmts = wdata.get("formations", [])
    params = _generate_drilling_parameters(well_id, td, fmts, step_m=step_m)
    return {
        "well_id": well_id,
        "well_name": wdata.get("name") or well_id,
        "total_depth_m": td,
        "point_count": len(params),
        "parameters": params,
    }



@app.post(
    "/wells/similarity",
    tags=["Wells & Geospatial"],
    summary="Compute Multi-Dimensional Well Similarity",
    description="Authenticated endpoint. Ranks nearby candidate offset wells against an active reference well across 6 weighted pillars (geo, formation, depth, trajectory, logs, risk).",
    response_model=SimilarityResponse,
    responses={
        **COMMON_AUTH_RESPONSES,
        400: {"description": "Missing reference_well_id or active_well"},
        404: {"description": "Reference well not found"},
    },
)
def compute_similarity(
    req: SimilarityRequest,
    _user: dict = Depends(get_current_user),
    _limiter: None = Depends(limiter_expensive),
):
    ref_id = req.reference_well_id
    if not ref_id and req.active_well:
        ref_id = req.active_well.get("well_id") if isinstance(req.active_well, dict) else getattr(req.active_well, "well_id", None)
    if not ref_id:
        raise HTTPException(status_code=400, detail="Missing reference_well_id or active_well")

    from geo.map_view import _fetch_wells_with_events
    from graph.offset_edges import haversine
    all_wells = _fetch_wells_with_events()
    ref_well = next((w for w in all_wells if (w.get("id") == ref_id or w.get("well_id") == ref_id)), None)

    if not ref_well:
        try:
            ref_well = get_well_by_id(ref_id, _user=_user)
        except Exception:
            raise HTTPException(status_code=404, detail=f"Reference well '{ref_id}' not found")

    ref_lat = ref_well.get("lat")
    ref_lon = ref_well.get("lon")
    ref_name = ref_well.get("name") or ref_well.get("well_name") or ref_id

    candidates_with_distance = []
    for w in all_wells:
        cand_id = w.get("id") or w.get("well_id")
        if cand_id == ref_id:
            continue
        c_lat = w.get("lat")
        c_lon = w.get("lon")
        if c_lat is None or c_lon is None or ref_lat is None or ref_lon is None:
            continue
        dist = haversine(ref_lat, ref_lon, c_lat, c_lon)
        if dist <= req.radius_km:
            cand_copy = dict(w)
            cand_copy["distance_km"] = dist
            candidates_with_distance.append(cand_copy)

    ranked = rank_similar_wells(
        reference_well=ref_well,
        candidate_wells=candidates_with_distance,
        max_radius_km=req.radius_km,
        top_k=req.top_k,
        weights=req.weights,
    )

    return SimilarityResponse(
        reference_well_id=ref_id,
        reference_well_name=ref_name,
        total_candidates=len(candidates_with_distance),
        weights_used=normalize_weights(req.weights),
        results=ranked,
    )


@app.get(
    "/wells/{well_id}/similar",
    tags=["Wells & Geospatial"],
    summary="Get Most Similar Offset Wells",
    description="Authenticated convenience endpoint. Returns the top-k most similar offset wells for the given well_id across the 6-pillar similarity index.",
    response_model=SimilarityResponse,
    responses={
        **COMMON_AUTH_RESPONSES,
        404: {"description": "Well not found"},
    },
)
def get_similar_wells_by_id(
    well_id: str,
    radius_km: float = 50.0,
    top_k: int = 10,
    _user: dict = Depends(get_current_user),
    _limiter: None = Depends(limiter_expensive),
):
    req = SimilarityRequest(reference_well_id=well_id, radius_km=radius_km, top_k=top_k)
    return compute_similarity(req, _user=_user, _limiter=_limiter)


@app.get(
    "/wells/{well_id}/logs",
    tags=["Wells & Geospatial"],
    summary="Get Well Wireline Log Tracks",
    description="Authenticated endpoint. Returns continuous depth-indexed wireline log curves (GR, RHOB, NPHI, RDEP, DTC, CALI, PEF) and corresponding predicted lithology for multi-track visualization.",
    responses={
        **COMMON_AUTH_RESPONSES,
        404: {"description": "Well not found"},
    },
)
def get_well_logs(
    well_id: str,
    _user: dict = Depends(get_current_user),
):
    import numpy as np
    from data_foundation.master_schema import load_wireline_master
    df = load_wireline_master()
    if not df.empty and "well_id" in df.columns:
        well_df = df[df["well_id"] == well_id].sort_values("depth_m")
        if not well_df.empty:
            logs = well_df.to_dict(orient="records")
            depths = [r["depth_m"] for r in logs]
            return {
                "well_id": well_id,
                "log_count": len(logs),
                "depth_range": [min(depths), max(depths)],
                "logs": logs,
            }

    # If master parquet has no logs for this well, synthesize continuous log tracks based on well's formations
    try:
        well_data = get_well_by_id(well_id, _user=_user)
    except Exception:
        raise HTTPException(status_code=404, detail=f"Well '{well_id}' not found")

    td = well_data.get("total_depth_m") or 3000.0
    formations = well_data.get("formations", [])

    start_d = 200.0
    end_d = float(td)
    sample_depths = np.arange(start_d, end_d, 10.0)

    litho_signatures = {
        "sandstone": {"gr": 35.0, "rhob": 2.35, "nphi": 0.20, "rdep": 25.0, "dtc": 80.0, "cali": 8.5, "pef": 2.1, "pred": "Sandstone"},
        "shale": {"gr": 115.0, "rhob": 2.58, "nphi": 0.35, "rdep": 4.5, "dtc": 110.0, "cali": 9.2, "pef": 3.2, "pred": "Shale"},
        "limestone": {"gr": 20.0, "rhob": 2.71, "nphi": 0.08, "rdep": 85.0, "dtc": 55.0, "cali": 8.5, "pef": 5.0, "pred": "Limestone"},
        "dolomite": {"gr": 22.0, "rhob": 2.85, "nphi": 0.12, "rdep": 110.0, "dtc": 50.0, "cali": 8.5, "pef": 3.1, "pred": "Dolomite"},
        "coal": {"gr": 30.0, "rhob": 1.45, "nphi": 0.55, "rdep": 40.0, "dtc": 135.0, "cali": 9.5, "pef": 0.8, "pred": "Coal"},
    }

    logs = []
    rng = np.random.default_rng(abs(hash(well_id)) % (2**32))

    for d in sample_depths:
        fmt_litho = "shale"
        for fmt in formations:
            top = fmt.get("top_depth_m") or 0.0
            base = fmt.get("base_depth_m") or td
            if top <= d <= base:
                fmt_litho = (fmt.get("lithology") or "shale").lower()
                break

        sig = litho_signatures.get(fmt_litho, litho_signatures["shale"])
        gr_val = float(np.clip(sig["gr"] + rng.normal(0, 8), 10, 200))
        rhob_val = float(np.clip(sig["rhob"] + rng.normal(0, 0.04), 1.2, 3.0))
        nphi_val = float(np.clip(sig["nphi"] + rng.normal(0, 0.02), 0.01, 0.6))
        rdep_val = float(max(0.5, sig["rdep"] * (1.0 + rng.normal(0, 0.15))))
        dtc_val = float(np.clip(sig["dtc"] + rng.normal(0, 5), 40, 150))
        cali_val = float(np.clip(sig["cali"] + rng.normal(0, 0.2), 7.5, 12))
        pef_val = float(np.clip(sig["pef"] + rng.normal(0, 0.3), 1.0, 7.0))

        logs.append({
            "depth_m": round(float(d), 1),
            "gr": round(gr_val, 1),
            "rhob": round(rhob_val, 2),
            "nphi": round(nphi_val, 3),
            "rdep": round(rdep_val, 2),
            "dtc": round(dtc_val, 1),
            "cali": round(cali_val, 2),
            "pef": round(pef_val, 2),
            "predicted_lithology": sig["pred"],
        })

    return {
        "well_id": well_id,
        "log_count": len(logs),
        "depth_range": [float(sample_depths[0]), float(sample_depths[-1])] if len(sample_depths) > 0 else [0.0, 0.0],
        "logs": logs,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Location-Aware Risk Assessment (ENHANCED)
# Merges Map + Risk: auto-discovers nearby wells & computes enriched offset stats
# ─────────────────────────────────────────────────────────────────────────────

@app.post(
    "/assess_location",
    tags=["Wells & Geospatial"],
    summary="Pre-Drill Location Risk Assessment",
    description="Authenticated endpoint. Unified assessment combining spatial offset wells, formation baselines, ML risk scoring, and interactive map generation.",
    responses={
        **COMMON_AUTH_RESPONSES,
        422: {"description": "Validation Error: Coordinates or radius out of valid range"},
    },
)
def assess_location(
    req: LocationQuery,
    _user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_expensive),
):
    """
    Unified location assessment endpoint (enhanced).

    1. Finds nearby wells within radius_km of (lat, lon)
    2. Generates a Folium map
    3. Computes enriched offset stats (18 metrics) from nearby wells' events
    4. Merges user-provided inputs with auto-computed features
    5. Runs ML risk prediction or falls back to weighted scoring heuristic
    6. Identifies top risk factors contributing to the prediction
    7. Returns everything together
    """
    try:
        validate_location(req.lat, req.lon, req.radius_km)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # Step 1-2: generate map + get nearby wells
    m, nearby_wells = generate_offset_map(req.lat, req.lon, req.radius_km)
    map_html = m.get_root().render()

    # Step 3: compute enriched offset statistics from real nearby data
    stats = compute_offset_stats(nearby_wells)

    # Step 4: build full feature dict merging auto-computed + user-supplied
    # Encode trajectory
    trajectory_map = {'vertical': 0, 'directional': 1, 'horizontal': 2, 'ERD': 3}
    trajectory_encoded = trajectory_map.get(req.well_trajectory or '', 0)

    features = {
        # Original features
        "total_depth":                  req.total_depth,
        "num_offset_wells":             stats["num_offset_wells"],
        "num_offset_kicks":             stats["num_offset_kicks"],
        "num_offset_losses":            stats["num_offset_losses"],
        "avg_offset_npt":               stats["avg_offset_npt"],
        # New auto-computed features
        "num_offset_stuck_pipe":        stats["num_offset_stuck_pipe"],
        "num_offset_blowouts":          stats["num_offset_blowouts"],
        "max_offset_mud_weight":        stats["max_offset_mud_weight"],
        "min_offset_mud_weight":        stats["min_offset_mud_weight"],
        "mud_weight_range":             stats["mud_weight_range"],
        "max_offset_event_depth":       stats["max_offset_event_depth"],
        "total_offset_npt":             stats["total_offset_npt_hours"],
        "num_offset_events_total":      stats["num_offset_events_total"],
        "num_formations_avg":           stats["num_formations_avg"],
        "has_reactive_shale":           int(stats["has_reactive_shale"]),
        "num_equipment_avg":            stats["num_equipment_avg"],
        "nearest_offset_distance_km":   stats["nearest_offset_distance_km"],
        "offset_distance_weighted_risk": stats["offset_distance_weighted_risk"],
        # Derived
        "event_depth_ratio":            (stats["max_offset_event_depth"] / req.total_depth
                                         if req.total_depth > 0 else 0.0),
        # User-supplied (with defaults)
        "trajectory_encoded":           trajectory_encoded,
        "pore_pressure_ppg":            0.0,  # from graph if available
        "fracture_gradient_ppg":        0.0,  # from graph if available
        "num_casing_strings":           req.num_casing_strings or 0,
        "num_equipment":                0,
        "num_target_formations":        0,
    }

    # Step 5: run ML prediction (graceful if model not trained yet)
    risk_prediction = predict_risk(features)

    # If model not trained, use weighted scoring heuristic
    if "error" in risk_prediction:
        risk_prediction = _heuristic_risk_assessment(stats, req)

    # Step 6: identify risk factors
    risk_factors = _compute_risk_factors(stats, req)

    # Sanitize nearby wells for JSON response
    wells_response = []
    for w in nearby_wells:
        wells_response.append({
            "well_id":  w.get("id"),
            "name":     w.get("name"),
            "lat":      w.get("lat"),
            "lon":      w.get("lon"),
            "distance_km": w.get("distance"),
            "events":   [e for e in w.get("events", []) if e],
        })

    return {
        "nearby_wells":    wells_response,
        "map_html":        map_html,
        "offset_stats":    stats,
        "features_used":   features,
        "risk_prediction": risk_prediction,
        "risk_factors":    risk_factors,
    }


def _heuristic_risk_assessment(stats, req):
    """Multi-factor weighted scoring heuristic when ML model is unavailable.

    Replaces the old simplistic 'any kick OR >2 losses -> High' with a
    nuanced weighted scoring system considering all available data.
    """
    score = 0
    max_score = 0  # Track maximum possible score for probability estimation

    # Kick history (high impact)
    max_score += 30
    if stats["num_offset_kicks"] > 0:
        score += 30

    # Loss history
    max_score += 20
    if stats["num_offset_losses"] > 2:
        score += 20
    elif stats["num_offset_losses"] > 0:
        score += 10

    # Stuck pipe history (very expensive hazard)
    max_score += 25
    if stats["num_offset_stuck_pipe"] > 0:
        score += 25

    # Blowout history (catastrophic risk)
    max_score += 40
    if stats["num_offset_blowouts"] > 0:
        score += 40

    # High average NPT
    max_score += 15
    if stats["avg_offset_npt"] > 48:
        score += 15
    elif stats["avg_offset_npt"] > 24:
        score += 8

    # Deep well risk
    max_score += 10
    if req.total_depth > 3000:
        score += 10
    elif req.total_depth > 2000:
        score += 5

    # Troublesome lithology
    max_score += 10
    if stats.get("has_reactive_shale"):
        score += 10

    # Narrow mud weight window
    max_score += 10
    if 0 < stats.get("mud_weight_range", 0) < 0.5:
        score += 10

    # High event density
    max_score += 10
    if stats["num_offset_events_total"] > 5:
        score += 10

    # Determine risk category (3-tier)
    if score >= 60:
        risk_category = "High"
    elif score >= 30:
        risk_category = "Medium"
    else:
        risk_category = "Low"

    # Estimate pseudo-probability from score
    pseudo_prob = score / max_score if max_score > 0 else 0.0

    return {
        "high_risk_probability": None,
        "predicted_npt_hours":   None,
        "risk_category":         risk_category,
        "heuristic_score":       score,
        "heuristic_max_score":   max_score,
        "heuristic_confidence":  round(pseudo_prob, 2),
        "note": "ML model not trained yet — using weighted scoring heuristic.",
    }


def _compute_risk_factors(stats, req):
    """Identifies and ranks the top risk factors based on offset data."""
    factors = []

    if stats["num_offset_kicks"] > 0:
        factors.append({
            "factor": "Kick History",
            "severity": "high",
            "detail": f"{stats['num_offset_kicks']} kick event(s) in nearby wells",
        })

    if stats["num_offset_blowouts"] > 0:
        factors.append({
            "factor": "Blowout History",
            "severity": "critical",
            "detail": f"{stats['num_offset_blowouts']} blowout event(s) — extreme caution required",
        })

    if stats["num_offset_stuck_pipe"] > 0:
        factors.append({
            "factor": "Stuck Pipe Risk",
            "severity": "high",
            "detail": f"{stats['num_offset_stuck_pipe']} stuck pipe event(s) in offset wells",
        })

    if stats["num_offset_losses"] > 0:
        severity = "high" if stats["num_offset_losses"] > 2 else "medium"
        factors.append({
            "factor": "Lost Circulation",
            "severity": severity,
            "detail": f"{stats['num_offset_losses']} loss event(s) in nearby wells",
        })

    if stats.get("has_reactive_shale"):
        factors.append({
            "factor": "Reactive Shale",
            "severity": "medium",
            "detail": "Offset wells penetrated reactive shale/clay formations",
        })

    if stats.get("mud_weight_range", 0) > 0 and stats["mud_weight_range"] < 0.5:
        factors.append({
            "factor": "Narrow Mud Window",
            "severity": "medium",
            "detail": f"Mud weight range of only {stats['mud_weight_range']:.1f} ppg in offset wells",
        })

    if req.total_depth > 3000:
        factors.append({
            "factor": "Deep Well",
            "severity": "medium",
            "detail": f"Target depth {req.total_depth:.0f}m increases complexity",
        })

    if stats["avg_offset_npt"] > 24:
        factors.append({
            "factor": "High NPT Area",
            "severity": "high" if stats["avg_offset_npt"] > 48 else "medium",
            "detail": f"Average {stats['avg_offset_npt']:.1f} hours NPT in nearby wells",
        })

    if stats["num_offset_wells"] == 0:
        factors.append({
            "factor": "No Offset Data",
            "severity": "medium",
            "detail": "No nearby wells found — limited data confidence",
        })

    # Sort by severity
    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    factors.sort(key=lambda f: severity_order.get(f["severity"], 99))

    return factors


# ─────────────────────────────────────────────────────────────────────────────
# MODIFIED — Location-Scoped RAG Chat
# When lat/lon/radius provided, only answers from nearby wells' data
# ─────────────────────────────────────────────────────────────────────────────

@app.post(
    "/chat",
    tags=["Knowledge & RAG"],
    summary="Conversational Drilling Assistant (RAG)",
    description="Authenticated endpoint. Queries the FAISS knowledge index and uses LLM generation to answer technical drilling questions with prompt injection defense.",
    responses={
        **COMMON_AUTH_RESPONSES,
        400: {"description": "Query cannot be empty or invalid"},
        503: {"description": "Search index empty or unavailable"},
    },
)
def chat_rag(
    req: RAGQuery,
    _user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_expensive),
):
    # Sanitize input
    query_clean = req.query.strip()
    if len(query_clean) > 500:
        query_clean = query_clean[:500]
    
    # Strip markdown code fences
    query_clean = re.sub(r'```.*?```', '', query_clean, flags=re.DOTALL)
    query_clean = re.sub(r'`.*?`', '', query_clean)
    
    if not query_clean:
        raise HTTPException(status_code=400, detail="Query cannot be empty after sanitization")

    if not search_index.metadata:
        raise HTTPException(
            status_code=503,
            detail="Search index is empty. Please ingest some documents first.")

    # Determine if we should scope to nearby wells
    filter_ids = None
    scope_label = "all wells"
    if req.lat is not None and req.lon is not None and req.radius_km is not None:
        try:
            validate_location(req.lat, req.lon, req.radius_km)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
        filter_ids = get_nearby_well_ids(req.lat, req.lon, req.radius_km)
        scope_label = f"wells within {req.radius_km} km of ({req.lat}, {req.lon})"
        if not filter_ids:
            return {
                "answer": f"No wells found within {req.radius_km} km of the given coordinates.",
                "sources": [],
                "scope": scope_label
            }

    results = search_index.search(query_clean, k=3, filter_well_ids=filter_ids)

    if not results:
        return {
            "answer": "No relevant documents found for your query in the specified area.",
            "sources": [],
            "scope": scope_label
        }

    excerpts = []
    sources = []
    context = ""
    for r in results:
        meta = r.get("metadata", {})
        source_label = meta.get("source_label") or f"{meta.get('well_id', 'unknown')} ({meta.get('source_type', 'unknown')})"
        excerpt_text = meta.get("text", "")
        excerpts.append({
            "well_id": meta.get("well_id"),
            "source_type": meta.get("source_type"),
            "source_file": meta.get("source_file"),
            "source_pages": meta.get("source_pages", []),
            "source_label": source_label,
            "text": excerpt_text,
            "similarity_distance": round(float(r.get("distance", 0.0)), 4)
        })
        sources.append(source_label)
        context += f"--- START CONTEXT FROM {source_label} ---\n{excerpt_text}\n--- END CONTEXT ---\n\n"

    unique_sources = list(dict.fromkeys(sources))

    # Core Mode: hybrid direct retrieval (no LLM call; verifiable evidence)
    if not req.explain_with_llm:
        return {
            "answer": "\n\n".join(e["text"] for e in excerpts[:2]),
            "excerpts": excerpts,
            "sources": unique_sources,
            "scope": scope_label,
            "mode": "vector_retrieval_only",
            "llm_explained": False
        }

    # Optional Mode: LLM Plain-Language Explanation
    system_prompt = (
        "You are an expert drilling engineer assistant for the National Well Intelligence System. "
        "Answer the user's question using ONLY the provided drilling context excerpts. "
        "Be concise, technical, and precise. Cite the specific well and source where relevant. "
        "If the context does not contain enough information, state what is missing clearly."
    )
    prompt = f"Question: {query_clean}\n\nDrilling Context:\n{context}\n\nPlease provide a clear, professional answer with recommendations based on this historical data:"

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user",   "content": prompt}
            ]
        )
        answer = response.choices[0].message.content
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"LLM request failed: {e}")

    return {
        "answer": answer,
        "excerpts": excerpts,
        "sources": unique_sources,
        "scope": scope_label,
        "mode": "llm_plain_language",
        "llm_explained": True
    }


@app.post(
    "/rag/search",
    tags=["Knowledge & RAG"],
    summary="Evidence-Backed Hybrid Vector + BM25 + GraphRAG Search",
    description="Authenticated endpoint. Executes hybrid retrieval combining dense FAISS embeddings, BM25 lexical ranking, and strict metadata filtering (well, formation, event type, depth range). Expands graph context via Neo4j and returns verified EvidenceItem and SourceCitation objects.",
    responses=COMMON_AUTH_RESPONSES,
    response_model=RAGSearchResponse,
)
def rag_search_endpoint(
    req: RAGSearchRequest,
    _user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_expensive),
):
    query_clean = req.query.strip()
    if not query_clean:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")
    try:
        response = hybrid_retriever.search(req)
        return response
    except Exception as exc:
        logger.error(f"GraphRAG search failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Hybrid search failed: {exc}")


@app.post(
    "/recommendations/generate",
    tags=["Recommendations & Mitigation"],
    summary="Generate Grounded Mitigation Recommendations",
    description="Authenticated endpoint. Synthesizes empirical offset well evidence (HISTORICAL_DDR) with deterministic API RP 59 / IADC well-control engineering rules (ENGINEERING_RULE) to produce prioritized mitigation guidance with full citation provenance, ranking score breakdowns, and safety escalation guardrails.",
    responses=COMMON_AUTH_RESPONSES,
    response_model=RecommendationResponse,
)
def generate_recommendations_endpoint(
    req: RecommendationRequest,
    _user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_expensive),
):
    try:
        engine = get_recommendation_engine()
        return engine.generate_recommendations(req)
    except Exception as exc:
        logger.error(f"Recommendation generation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Recommendation engine error: {exc}")


@app.post(
    "/recommendations",
    tags=["Recommendations & Mitigation"],
    summary="Get Multi-Tier Grounded Recommendations [Phase 9]",
    description="Authenticated endpoint. Evaluates active well depth, formation, and hazard indicators to generate multi-tier recommendations separated by provenance: [HISTORICAL DDR EVIDENCE], [ENGINEERING SOP], and [ML PREDICTIVE GUIDANCE].",
    responses=COMMON_AUTH_RESPONSES,
    response_model=RecommendationResponse,
)
def get_recommendations_endpoint(
    req: RecommendationRequest,
    _user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_expensive),
):
    """Phase 9 multi-tier recommendation endpoint."""
    try:
        engine = get_recommendation_engine()
        return engine.generate_recommendations(req)
    except Exception as exc:
        logger.error(f"Recommendation generation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Recommendation engine error: {exc}")


# ── Existing endpoints (backward compatible) ────────────────────────────────

@app.post(
    "/predict_risk",
    tags=["Machine Learning"],
    summary="Predict Drilling Risk (Random Forest)",
    description="Authenticated endpoint. Predicts hazard risk classification (low/medium/high) and class probabilities using the trained Random Forest model.",
    responses={
        **COMMON_AUTH_RESPONSES,
        503: {"description": "ML model file not found or failed to load"},
    },
)
def predict_risk_endpoint(req: RiskQuery, _user: dict = Depends(get_current_user)):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_risk(features)
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


@app.get(
    "/model/feature_importances",
    tags=["Machine Learning"],
    summary="Get ML Feature Importances",
    description="Authenticated endpoint. Returns the relative Gini importance of each feature in the Random Forest hazard model.",
    responses={
        **COMMON_AUTH_RESPONSES,
        503: {"description": "Feature importances file not available"},
    },
)
def get_feature_importances(_user: dict = Depends(get_current_user)):
    fi_path = os.path.join(BASE_DIR, "data", "models", "feature_importances.csv")
    if not os.path.exists(fi_path):
        raise HTTPException(
            status_code=503,
            detail="Feature importances not available. Train the model first.")
    df = pd.read_csv(fi_path)
    return df.to_dict(orient="records")


@app.post(
    "/ml/predict_lithology",
    tags=["Machine Learning"],
    summary="Predict Lithology from Wireline Logs",
    description="Authenticated endpoint. Classifies geological lithology (Sandstone, Shale, Limestone, Dolomite, Chalk, Marl, etc.) from wireline log measurements (GR, RHOB, NPHI, RDEP, DTC, CALI, PEF) using ML models trained on FORCE 2020.",
    response_model=LithologyPredictionResponse,
    responses=COMMON_AUTH_RESPONSES,
)
def predict_lithology_endpoint(
    req: LithologyPredictionRequest,
    _user: dict = Depends(get_current_user),
    _limiter: None = Depends(limiter_expensive),
):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    res = predict_lithology(features)
    return LithologyPredictionResponse(**res)


# ─────────────────────────────────────────────────────────────────────────────
# REAL-TIME DRILLING SIMULATION & ALERTS
# Fulfills PS-26121 requirement (vi): real-time alerts & recommendations
# ── WebSocket Connection Manager (Phase 6F) ────────────────────────────────

class ConnectionManager:
    """Manages multiple WebSocket connections with fan-out and per-client queues.
    
    Broadcasts telemetry to all connected clients independently.
    Slow clients do not block fast clients — bounded queue per client.
    """
    
    QUEUE_SIZE = 10  # Max backlogged messages per client
    HEARTBEAT_INTERVAL = 30  # Seconds between ping frames
    
    def __init__(self):
        self._connections: dict[int, tuple[WebSocket, asyncio.Queue]] = {}
        self._lock = asyncio.Lock()
        self._next_id = 0
        self._heartbeat_task: Optional[asyncio.Task] = None
    
    async def connect(self, websocket: WebSocket) -> int:
        """Registers a new WebSocket connection. Returns connection ID."""
        await websocket.accept()
        queue: asyncio.Queue = asyncio.Queue(maxsize=self.QUEUE_SIZE)
        async with self._lock:
            conn_id = self._next_id
            self._next_id += 1
            self._connections[conn_id] = (websocket, queue)
            client_count = len(self._connections)
        record_ws_clients(client_count)
        logger.info("WebSocket client %d connected (total: %d)", conn_id, client_count)
        return conn_id
    
    async def disconnect(self, conn_id: int):
        """Removes and cleans up a WebSocket connection."""
        async with self._lock:
            if conn_id in self._connections:
                del self._connections[conn_id]
            client_count = len(self._connections)
        record_ws_clients(client_count)
        logger.info("WebSocket client %d disconnected (remaining: %d)", conn_id, client_count)
    
    async def broadcast(self, message: dict):
        """Puts message on each client's queue. Drops if queue full (backpressure)."""
        async with self._lock:
            conns = list(self._connections.values())
        for _ws, queue in conns:
            try:
                queue.put_nowait(message)
            except asyncio.QueueFull:
                pass  # Slow client — drop this frame for backpressure
    
    async def client_sender(self, conn_id: int):
        """Drains a client's queue and sends messages. Runs as a task per connection."""
        while True:
            async with self._lock:
                if conn_id not in self._connections:
                    break
                ws, queue = self._connections[conn_id]
            try:
                message = await queue.get()
                if message is None:  # Sentinel: stop
                    break
                await ws.send_json(message)
            except Exception as exc:
                logger.warning("WebSocket send error for client %d: %s", conn_id, exc)
                break
        await self.disconnect(conn_id)
    
    async def _heartbeat_loop(self):
        """Sends periodic ping to all clients to keep connections alive."""
        while True:
            await asyncio.sleep(self.HEARTBEAT_INTERVAL)
            async with self._lock:
                conns = list(self._connections.items())
            for conn_id, (ws, _queue) in conns:
                try:
                    await ws.send_json({"type": "heartbeat", "ts": time.time()})
                except Exception:
                    await self.disconnect(conn_id)
    
    def start_heartbeat(self):
        """Starts the background heartbeat task."""
        if self._heartbeat_task is None or self._heartbeat_task.done():
            self._heartbeat_task = asyncio.create_task(self._heartbeat_loop())
    
    @property
    def client_count(self) -> int:
        return len(self._connections)


_connection_manager = ConnectionManager()
_is_broadcasting: bool = False
_broadcaster_lock = asyncio.Lock()

# Global simulator, alert engine, rolling feature engine, and anomaly detector instances
_simulator: Optional[DrillingSimulator] = None
_alert_engine = AlertEngine()
_rolling_engine = RollingFeatureEngine(window_size=20)
_anomaly_detector: Optional[DrillingAnomalyDetector] = None

def get_anomaly_detector() -> DrillingAnomalyDetector:
    global _anomaly_detector
    if _anomaly_detector is None:
        _anomaly_detector = DrillingAnomalyDetector.load_or_train()
    return _anomaly_detector

def _enrich_point_with_anomaly(point: dict) -> dict:
    """Enriches a telemetry dictionary with rolling features and ML anomaly detection."""
    try:
        detector = get_anomaly_detector()
        feat_dict = _rolling_engine.add_point(point)
        res = detector.predict(feat_dict)
        point["anomaly_score"] = res.anomaly_score
        point["anomaly_severity"] = res.severity
        point["anomaly_flags"] = res.flags
        point["model_version"] = res.model_version
    except Exception as e:
        logger.warning(f"ML anomaly evaluation skipped: {e}")
        point["anomaly_score"] = 0.0
        point["anomaly_severity"] = "normal"
        point["anomaly_flags"] = []
    return point


class SimulatorConfig(BaseModel):
    well_id: str = "SIM-001"
    start_depth: float = 0.0
    target_depth: float = 3200.0
    base_rop: float = 15.0
    interval_sec: float = 2.0

    # Optional: set offset baselines for alerts
    lat: Optional[float] = None
    lon: Optional[float] = None
    radius_km: Optional[float] = 10.0


@app.post(
    "/realtime/start",
    tags=["Realtime Operations"],
    summary="Start Drilling Rig Simulator [Engineer/Admin]",
    description="Role: Engineer or Admin required. Starts synthetic rig telemetry generator with formation profile, sensor noise, and configurable interval.",
    responses=RBAC_ENGINEER_RESPONSES,
)
def start_simulator(config: SimulatorConfig, _user: dict = Depends(require_role("admin", "engineer"))):
    """Starts the drilling simulator with the given configuration.
    If lat/lon provided, loads offset baselines for proactive alerts."""
    global _simulator, _alert_engine

    _simulator = DrillingSimulator(
        well_id=config.well_id,
        start_depth=config.start_depth,
        target_depth=config.target_depth,
        base_rop=config.base_rop,
        interval_sec=config.interval_sec,
    )
    _simulator.start()


    # Load offset baselines for alert engine if location provided
    if config.lat is not None and config.lon is not None:
        try:
            _, nearby = generate_offset_map(config.lat, config.lon, config.radius_km)
            stats = compute_offset_stats(nearby)

            # Collect specific event depths for proximity alerts
            kick_depths = []
            loss_depths = []
            kick_well_ids = []
            loss_well_ids = []
            for w in nearby:
                for evt_type, evt_depth in zip(
                    w.get("event_type_list", []),
                    w.get("event_depths", [])
                ):
                    if evt_type == "kick" and evt_depth:
                        kick_depths.append(evt_depth)
                        kick_well_ids.append(w.get("id", ""))
                    elif evt_type == "loss_circulation" and evt_depth:
                        loss_depths.append(evt_depth)
                        loss_well_ids.append(w.get("id", ""))

            baselines = {
                **stats,
                "offset_kick_depths": kick_depths,
                "offset_loss_depths": loss_depths,
                "kick_well_ids": list(set(kick_well_ids)),
                "loss_well_ids": list(set(loss_well_ids)),
                "avg_torque": 10.0,
                "avg_hook_load": 180.0,
                "avg_flow_rate": 450.0,
            }
            _alert_engine = AlertEngine(offset_baselines=baselines)
        except Exception as e:
            logger.warning("Could not load offset baselines: %s", e)
            _alert_engine = AlertEngine()

    log_audit_event(
        action="simulator_started",
        resource="simulator",
        user=_user,
        method="POST",
        endpoint="/realtime/start",
        status="success",
        details={"well_id": config.well_id, "target_depth": config.target_depth},
    )
    return {"status": "started", "well_id": config.well_id,
            "target_depth": config.target_depth}


@app.post(
    "/realtime/stop",
    tags=["Realtime Operations"],
    summary="Stop Drilling Rig Simulator [Engineer/Admin]",
    description="Role: Engineer or Admin required. Stops the running telemetry simulator and releases active simulation resources.",
    responses=RBAC_ENGINEER_RESPONSES,
)
def stop_simulator(_user: dict = Depends(require_role("admin", "engineer"))):
    """Stops the running simulator."""
    global _simulator
    if _simulator:
        _simulator.stop()
        _simulator = None
        log_audit_event(
            action="simulator_stopped",
            resource="simulator",
            user=_user,
            method="POST",
            endpoint="/realtime/stop",
            status="success",
        )
        return {"status": "stopped"}
    return {"status": "not_running"}


class ReplayConfig(BaseModel):
    well_id: str = "VOLVE-01"
    source_dataset: str = "volve"  # "volve" or "synthetic"
    playback_speed: float = 1.0    # 1.0, 2.0, 5.0, 10.0
    file_path: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    radius_km: Optional[float] = 10.0


@app.post(
    "/realtime/replay/start",
    tags=["Realtime Operations"],
    summary="Start Historical Telemetry Replay [Engineer/Admin]",
    description="Role: Engineer or Admin required. Starts historical drilling telemetry playback (e.g. Volve dataset or fixture) with configurable speed multiplier (1x, 2x, 5x, 10x).",
    responses=RBAC_ENGINEER_RESPONSES,
)
def start_replay(config: ReplayConfig, _user: dict = Depends(require_role("admin", "engineer"))):
    """Starts historical drilling telemetry replay."""
    global _simulator, _alert_engine, _rolling_engine
    _rolling_engine.reset()

    speed = max(0.25, min(config.playback_speed, 10.0))
    interval_sec = max(0.05, 2.0 / speed)

    if config.source_dataset.lower() == "volve":
        source = VolveTelemetrySource(
            file_path=config.file_path,
            well_id=config.well_id,
            playback_speed=speed,
        )
        _simulator = DrillingSimulator(
            well_id=config.well_id,
            interval_sec=interval_sec,
            source=source,
        )
    else:
        _simulator = DrillingSimulator(
            well_id=config.well_id,
            interval_sec=interval_sec,
        )

    _simulator.start()

    # Load offset baselines for alert engine if location provided
    if config.lat is not None and config.lon is not None:
        try:
            _, nearby = generate_offset_map(config.lat, config.lon, config.radius_km)
            stats = compute_offset_stats(nearby)
            _alert_engine = AlertEngine(offset_baselines=stats)
        except Exception:
            _alert_engine = AlertEngine()
    else:
        _alert_engine = AlertEngine()

    is_fixture = getattr(getattr(_simulator, "source", None), "is_fixture_data", False)

    log_audit_event(
        action="replay_started",
        resource="simulator",
        user=_user,
        method="POST",
        endpoint="/realtime/replay/start",
        status="success",
        details={
            "well_id": config.well_id,
            "source": config.source_dataset,
            "speed": speed,
            "is_fixture": is_fixture,
        },
    )

    return {
        "status": "started",
        "well_id": config.well_id,
        "source_dataset": config.source_dataset,
        "playback_speed": speed,
        "interval_sec": interval_sec,
        "is_fixture_data": is_fixture,
    }


class ReplaySeekRequest(BaseModel):
    position: Optional[int] = None    # Seek by record index
    depth_m: Optional[float] = None   # Seek by depth in meters (preferred for drilling)


@app.post(
    "/realtime/replay/seek",
    tags=["Realtime Operations"],
    summary="Seek Replay to Position [Engineer/Admin]",
    description="Role: Engineer or Admin required. Seeks the historical telemetry replay to a specific record position or depth.",
    responses=RBAC_ENGINEER_RESPONSES,
)
def replay_seek(
    req: ReplaySeekRequest,
    _user: dict = Depends(require_role("admin", "engineer")),
):
    """Seeks replay to a specific position or depth."""
    if not _simulator:
        raise HTTPException(status_code=400, detail="No replay active. POST /realtime/replay/start first.")
    source = getattr(_simulator, "source", None)
    if source is None:
        raise HTTPException(status_code=400, detail="Seek is only supported for historical replay sources.")
    if req.depth_m is not None and hasattr(source, 'seek_to_depth'):
        success = source.seek_to_depth(req.depth_m)
        if success:
            _alert_engine.invalidate_corridor_cache()
        return {"status": "seeked", "type": "depth", "depth_m": req.depth_m, "position": source.current_position if success else -1, "success": success}
    elif req.position is not None:
        success = source.seek(req.position)
        if success:
            _alert_engine.invalidate_corridor_cache()
        return {"status": "seeked", "type": "position", "position": source.current_position if success else -1, "success": success}
    else:
        raise HTTPException(status_code=400, detail="Provide either 'position' (record index) or 'depth_m'.")


@app.post(
    "/realtime/replay/pause",
    tags=["Realtime Operations"],
    summary="Pause Replay [Engineer/Admin]",
    description="Role: Engineer or Admin required. Pauses the current historical telemetry replay without losing position.",
    responses=RBAC_ENGINEER_RESPONSES,
)
def replay_pause(_user: dict = Depends(require_role("admin", "engineer"))):
    """Pauses the current replay."""
    if not _simulator:
        raise HTTPException(status_code=400, detail="No replay active.")
    _simulator.pause()
    source = getattr(_simulator, "source", None)
    if source and hasattr(source, 'pause'):
        source.pause()
    return {"status": "paused"}


@app.post(
    "/realtime/replay/resume",
    tags=["Realtime Operations"],
    summary="Resume Replay [Engineer/Admin]",
    description="Role: Engineer or Admin required. Resumes a paused historical telemetry replay from its current position.",
    responses=RBAC_ENGINEER_RESPONSES,
)
def replay_resume(_user: dict = Depends(require_role("admin", "engineer"))):
    """Resumes a paused replay."""
    if not _simulator:
        raise HTTPException(status_code=400, detail="No replay active.")
    _simulator.resume()
    source = getattr(_simulator, "source", None)
    if source and hasattr(source, 'resume'):
        source.resume()
    return {"status": "resumed"}


class ReplaySpeedRequest(BaseModel):
    playback_speed: float  # 0.25, 0.5, 1.0, 2.0, 5.0, 10.0


@app.post(
    "/realtime/replay/speed",
    tags=["Realtime Operations"],
    summary="Change Replay Speed [Engineer/Admin]",
    description="Role: Engineer or Admin required. Changes the playback speed multiplier of the active replay (0.25x to 10x).",
    responses=RBAC_ENGINEER_RESPONSES,
)
def replay_speed(
    req: ReplaySpeedRequest,
    _user: dict = Depends(require_role("admin", "engineer")),
):
    """Changes replay playback speed."""
    if not _simulator:
        raise HTTPException(status_code=400, detail="No replay active.")
    speed = max(0.25, min(req.playback_speed, 10.0))
    new_interval = max(0.05, 2.0 / speed)
    _simulator.interval_sec = new_interval
    source = getattr(_simulator, "source", None)
    if source and hasattr(source, 'playback_speed'):
        source.playback_speed = speed
    logger.info("Replay speed changed to %sx (interval: %.2fs)", speed, new_interval)
    return {"status": "speed_changed", "playback_speed": speed, "interval_sec": round(new_interval, 3)}


@app.get(
    "/realtime/replay/status",
    tags=["Realtime Operations"],
    summary="Get Replay Status",
    description="Authenticated endpoint. Returns the current replay state including position, total records, depth, speed, and paused state.",
    responses=COMMON_AUTH_RESPONSES,
)
def replay_status(_user: dict = Depends(get_current_user)):
    """Returns current replay position and state."""
    if not _simulator:
        return {"active": False}
    source = getattr(_simulator, "source", None)
    result: dict = {
        "active": True,
        "running": _simulator.running,
        "paused": getattr(_simulator, '_paused', False),
        "current_depth_m": round(_simulator.current_depth, 2),
        "interval_sec": round(_simulator.interval_sec, 3),
        "playback_speed": round(2.0 / max(_simulator.interval_sec, 0.01), 2),
        "source_type": source.source_name if source else "synthetic",
    }
    if source and hasattr(source, 'total_records'):
        result["total_records"] = source.total_records
        result["current_position"] = source.current_position
        result["current_index"] = source.current_position
        result["is_paused"] = source.is_paused
        result["progress_pct"] = round(source.current_position / max(source.total_records, 1) * 100, 1)
        result["progress_percent"] = result["progress_pct"]
        result["speed"] = getattr(source, 'playback_speed', result["playback_speed"])
    return result


@app.get(
    "/realtime/snapshot",
    tags=["Realtime Operations"],
    summary="Get Current Telemetry Snapshot",
    description="Authenticated endpoint. Returns a single instantaneous telemetry sensor data point (ROP, WOB, RPM, Torque, Mud In/Out, Gas) and active alerts.",
    responses={
        **COMMON_AUTH_RESPONSES,
        400: {"description": "Simulator not started. POST /realtime/start first."},
    },
)
def get_snapshot(_user: dict = Depends(get_current_user)):
    """Returns a single current data point from the simulator."""
    if not _simulator or not getattr(_simulator, "running", False):
        raise HTTPException(status_code=400, detail="Simulator not started.")
    point = _simulator.get_snapshot()
    point = _enrich_point_with_anomaly(point)
    alerts = _alert_engine.evaluate(point)
    return {
        "data": point,
        "alerts": [a.to_dict() for a in alerts],
    }


@app.get(
    "/ws/realtime/info",
    tags=["Realtime Operations"],
    summary="WebSocket Telemetry Specification",
    description="Informational endpoint documenting the /ws/realtime WebSocket connection requirements, JWT query parameter authentication, and JSON message schemas.",
    responses=COMMON_AUTH_RESPONSES,
)
def websocket_info(_user: dict = Depends(get_current_user)):
    """Specification of the /ws/realtime WebSocket protocol for external clients."""
    return {
        "endpoint": "/ws/realtime",
        "protocol": "ws",
        "authentication": {
            "query_parameter": "?token=<JWT_ACCESS_TOKEN>",
            "header": "Authorization: Bearer <JWT_ACCESS_TOKEN>",
        },
        "description": "Stream of DrillingDataPoint JSON messages and active alerts at configured interval_sec.",
        "test_instructions": "Connect using a WebSocket client (Postman, wscat, Python websockets) with a valid token query parameter.",
    }


@app.websocket("/ws/realtime")
async def websocket_realtime(websocket: WebSocket, token: Optional[str] = Query(None)):
    """WebSocket endpoint streaming real-time drilling telemetry to multiple concurrent clients.
    Uses ConnectionManager for fan-out, per-client bounded queues, and heartbeat."""
    raw_token = token
    if not raw_token:
        auth_header = websocket.headers.get("authorization")
        if auth_header and auth_header.startswith("Bearer "):
            raw_token = auth_header[7:].strip()
        elif auth_header:
            raw_token = auth_header.strip()

    if not raw_token:
        await websocket.close(code=1008, reason="Missing authentication token")
        return

    try:
        verify_token(raw_token)
    except HTTPException:
        await websocket.close(code=1008, reason="Invalid or expired token")
        return
    except Exception:
        await websocket.close(code=1008, reason="Authentication failed")
        return

    if not _simulator or not getattr(_simulator, "running", False):
        await websocket.accept()
        await websocket.send_json({"error": "Simulator not started. POST /realtime/start first."})
        await websocket.close()
        return

    conn_id = await _connection_manager.connect(websocket)
    sender_task = asyncio.create_task(_connection_manager.client_sender(conn_id))

    is_primary = False
    try:
        global _is_broadcasting
        async with _broadcaster_lock:
            if not _is_broadcasting:
                _is_broadcasting = True
                is_primary = True

        if is_primary:
            async for point in _simulator.stream():
                point = _enrich_point_with_anomaly(point)
                alerts = _alert_engine.evaluate(point)
                message = {
                    "type": "drilling_data",
                    "data": point,
                    "alerts": [a.to_dict() for a in alerts],
                    "active_alert_count": len(_alert_engine.get_active_alerts()),
                }
                await _connection_manager.broadcast(message)
                if conn_id not in _connection_manager._connections:
                    break
        else:
            while conn_id in _connection_manager._connections and getattr(_simulator, "running", False):
                await asyncio.sleep(0.05)
    except WebSocketDisconnect:
        logger.info("WebSocket client %d disconnected gracefully", conn_id)
    except Exception as exc:
        logger.warning("WebSocket error for client %d: %s", conn_id, exc)
    finally:
        if is_primary:
            async with _broadcaster_lock:
                _is_broadcasting = False
        sender_task.cancel()
        await _connection_manager.disconnect(conn_id)


@app.get(
    "/sse/realtime",
    tags=["Realtime Operations"],
    summary="Stream Realtime Telemetry via SSE",
    description="Authenticated endpoint. Server-Sent Events stream yielding JSON drilling telemetry data and proactive alerts. Set `max_points` (e.g. 5) to receive a bounded stream and close cleanly (ideal for testing in Swagger UI).",
    responses={
        **COMMON_AUTH_RESPONSES,
        200: {
            "description": "SSE event stream emitting `data: { ... }\\n\\n` events",
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
        },
        400: {"description": "Simulator not started. POST /realtime/start first."},
    },
)
async def sse_realtime(
    request: Request,
    max_points: Optional[int] = Query(None, description="Optional maximum number of data points to stream before closing the connection"),
    _user: dict = Depends(get_current_user),
):
    """Server-Sent Events endpoint for real-time drilling data.
    Alternative to WebSocket for clients that don't support WS."""
    if not _simulator or not getattr(_simulator, "running", False):
        raise HTTPException(status_code=400, detail="Simulator not started.")

    sim = _simulator

    async def event_generator():
        count = 0
        async for point in sim.stream():
            if await request.is_disconnected():
                break
            point = _enrich_point_with_anomaly(point)
            alerts = _alert_engine.evaluate(point)
            data = json_module.dumps({
                "data": point,
                "alerts": [a.to_dict() for a in alerts],
            })

            yield f"data: {data}\n\n"
            count += 1
            if count % 15 == 0:
                yield ": keepalive\n\n"
            if max_points is not None and count >= max_points:
                break
            if not getattr(sim, "running", False):
                break

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get(
    "/alerts/active",
    tags=["Alerts"],
    summary="Get Active Real-Time Alerts",
    description="Authenticated endpoint. Returns all currently triggered alerts (kicks, mud losses, stuck pipe indicators, torque spikes).",
    responses=COMMON_AUTH_RESPONSES,
)
def get_active_alerts(_user: dict = Depends(get_current_user)):
    """Returns all currently active alerts."""
    return _alert_engine.get_active_alerts()


@app.get(
    "/alerts/history",
    tags=["Alerts"],
    summary="Get Historical Alert Log",
    description="Authenticated endpoint. Returns chronological log of recent alerts and dismissal records.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_alert_history(limit: int = 50, _user: dict = Depends(get_current_user)):
    """Returns recent alert history."""
    return _alert_engine.get_alert_history(limit)


@app.post(
    "/alerts/{alert_id}/dismiss",
    tags=["Alerts"],
    summary="Dismiss Active Alert [Engineer/Admin]",
    description="Role: Engineer or Admin required. Dismisses an active alert with engineer acknowledgement.",
    responses={
        **RBAC_ENGINEER_RESPONSES,
        404: {"description": "Alert not found"},
    },
)
def dismiss_alert(alert_id: str, _user: dict = Depends(require_role("admin", "engineer"))):
    """Dismisses a specific alert."""
    if _alert_engine.dismiss_alert(alert_id):
        log_audit_event(
            action="alert_dismissed",
            resource="alert",
            user=_user,
            resource_id=alert_id,
            method="POST",
            endpoint=f"/alerts/{alert_id}/dismiss",
            status="success",
        )
        return {"status": "dismissed", "alert_id": alert_id}
    raise HTTPException(status_code=404, detail="Alert not found")

# ─────────────────────────────────────────────────────────────────────────────
# KNOWLEDGE REPOSITORY BROWSER
# Fulfills PS-26121 requirement (iii): searchable knowledge repository
# ─────────────────────────────────────────────────────────────────────────────

_local_knowledge_cache: Optional[List[Dict[str, Any]]] = None

def _load_local_knowledge_records() -> List[Dict[str, Any]]:
    global _local_knowledge_cache
    if _local_knowledge_cache is not None and len(_local_knowledge_cache) > 0:
        return _local_knowledge_cache

    default_mitigations = {
        "kick": "Shut-in well via annular BOP, performed Driller's Method kill with weighted mud",
        "loss_circulation": "Pumped 40 bbl calcium carbonate + mica LCM pill, reduced circulation rate",
        "stuck_pipe": "Worked string with max allowable overpull, spotted pipe-freeing surfactant pill",
        "blowout": "Activate BOP shear rams, establish well control lines, implement kill procedure",
    }

    records = []
    structured_dir = os.path.join(BASE_DIR, "data", "structured")
    if os.path.exists(structured_dir):
        for fname in os.listdir(structured_dir):
            if fname.endswith("_structured.json"):
                fpath = os.path.join(structured_dir, fname)
                try:
                    with open(fpath, "r", encoding="utf-8") as fp:
                        well_data = json_module.load(fp)
                    well_id = well_data.get("well_id", "")
                    well_name = well_data.get("well_name") or well_id
                    formations_list = [f.get("name") for f in well_data.get("formations", []) if f.get("name")]
                    for ev in well_data.get("drilling_events", []):
                        ev_type = ev.get("event_type") or ev.get("type", "other")
                        mitigation = (
                            ev.get("mitigation")
                            or ev.get("remedial_action")
                            or ev.get("lessons_learned")
                            or default_mitigations.get(ev_type.lower())
                            or "Monitor parameters and apply standard IADC well control procedures."
                        )
                        records.append({
                            "well_id": well_id,
                            "well_name": well_name,
                            "event_type": ev_type,
                            "depth_m": float(ev.get("depth_m", 0.0) or 0.0),
                            "description": ev.get("description", ""),
                            "npt_hours": float(ev.get("npt_hours", 0.0) or 0.0),
                            "mud_weight_ppg": float(ev.get("mud_weight_ppg", 0.0) or 0.0),
                            "mitigation": mitigation,
                            "formations": formations_list,
                        })
                except Exception:
                    continue
    _local_knowledge_cache = records
    return records


@app.get(
    "/knowledge/browse",
    tags=["Knowledge & RAG"],
    summary="Browse Knowledge Base",
    description="Authenticated endpoint. Browse historical drilling experiences, lessons learned, and NPT records filtered by event type, formation, or well ID.",
    responses=COMMON_AUTH_RESPONSES,
)
def browse_knowledge(
    event_type: Optional[str] = None,
    formation: Optional[str] = None,
    well_id: Optional[str] = None,
    limit: int = 50,
    _user: dict = Depends(get_current_user),
):
    """Browse the knowledge repository with filters.
    Returns structured event records with lessons learned."""
    from graph.loader import get_driver
    driver = None

    where_clauses = []
    params = {"limit": limit}

    if event_type:
        where_clauses.append("e.type = $event_type")
        params["event_type"] = event_type
    if well_id:
        where_clauses.append("w.well_id = $well_id")
        params["well_id"] = well_id

    where_str = "WHERE " + " AND ".join(where_clauses) if where_clauses else ""

    if formation:
        formation_clause = "MATCH (w)-[:PENETRATES]->(f:Formation {name: $formation})"
        params["formation"] = formation
    else:
        formation_clause = "OPTIONAL MATCH (w)-[:PENETRATES]->(f:Formation)"

    query = f"""
    MATCH (w:Well)-[:EXPERIENCED]->(e:Event)
    {where_str}
    {formation_clause}
    RETURN w.well_id AS well_id, w.name AS well_name,
           e.type AS event_type, e.depth_m AS depth_m,
           e.description AS description, e.npt_hours AS npt_hours,
           e.mud_weight_ppg AS mud_weight_ppg,
           e.mitigation AS mitigation,
           collect(DISTINCT f.name) AS formations
    ORDER BY e.type, e.depth_m
    LIMIT $limit
    """

    records = []
    try:
        driver = get_driver()
        with driver.session() as session:
            result = session.run(query, **params)
            for r in result:
                records.append(r.data())
    except Exception as e:
        logger.warning(f"Neo4j browse_knowledge query failed, falling back to local repository: {e}")
        all_records = _load_local_knowledge_records()
        filtered = []
        for r in all_records:
            if event_type and r.get("event_type", "").lower() != event_type.lower():
                continue
            if well_id and r.get("well_id", "").lower() != well_id.lower():
                continue
            if formation:
                fmts = [f.lower() for f in r.get("formations", [])]
                if formation.lower() not in fmts:
                    continue
            filtered.append(r)
        records = filtered[:limit]
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    return {"records": records, "total": len(records)}


@app.get(
    "/knowledge/event_types",
    tags=["Knowledge & RAG"],
    summary="List Known Drilling Event Types",
    description="Authenticated endpoint. Returns all distinct hazard and operational event types recorded in the knowledge base.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_event_types(_user: dict = Depends(get_current_user)):
    """Returns all distinct event types in the knowledge base."""
    from graph.loader import get_driver
    driver = None
    types = []

    query = """
    MATCH (e:Event)
    RETURN DISTINCT e.type AS event_type, count(e) AS count
    ORDER BY count DESC
    """
    try:
        driver = get_driver()
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                types.append(r.data())
    except Exception as e:
        logger.warning(f"Neo4j get_event_types query failed, falling back to local repository: {e}")
        counts = {}
        for r in _load_local_knowledge_records():
            et = r.get("event_type") or "other"
            counts[et] = counts.get(et, 0) + 1
        types = [{"event_type": k, "count": v} for k, v in sorted(counts.items(), key=lambda item: item[1], reverse=True)]
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    return types


@app.get(
    "/knowledge/formations",
    tags=["Knowledge & RAG"],
    summary="List Known Formations",
    description="Authenticated endpoint. Returns all distinct geological formation names recorded in the knowledge base.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_formations(_user: dict = Depends(get_current_user)):
    """Returns all distinct formations in the knowledge base."""
    from graph.loader import get_driver
    driver = None
    formations = []

    query = """
    MATCH (f:Formation)
    RETURN DISTINCT f.name AS name, f.lithology AS lithology,
           count(f) AS occurrences
    ORDER BY occurrences DESC
    """
    try:
        driver = get_driver()
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                formations.append(r.data())
    except Exception as e:
        logger.warning(f"Neo4j get_formations query failed, falling back to local repository: {e}")
        structured_dir = os.path.join(BASE_DIR, "data", "structured")
        form_counts = {}
        form_litho = {}
        if os.path.exists(structured_dir):
            for fname in os.listdir(structured_dir):
                if fname.endswith("_structured.json"):
                    try:
                        with open(os.path.join(structured_dir, fname), "r", encoding="utf-8") as fp:
                            wd = json_module.load(fp)
                        for f in wd.get("formations", []):
                            fname_val = f.get("name")
                            if fname_val:
                                form_counts[fname_val] = form_counts.get(fname_val, 0) + 1
                                if fname_val not in form_litho and f.get("lithology"):
                                    form_litho[fname_val] = f.get("lithology")
                    except Exception:
                        continue
        formations = [
            {"name": k, "lithology": form_litho.get(k, "Unknown"), "occurrences": v}
            for k, v in sorted(form_counts.items(), key=lambda item: item[1], reverse=True)
        ]
    finally:
        if driver:
            try:
                driver.close()
            except Exception:
                pass

    return formations



# ── Auth endpoints ──────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

@app.post(
    "/auth/login",
    response_model=LoginResponse,
    tags=["Authentication"],
    summary="User Login",
    description="Public endpoint. Authenticate using username and password to obtain a JWT Bearer access token for the 'Authorize' button in Swagger UI.",
    responses={
        200: {"description": "Authentication successful, returns JWT access token"},
        400: {"description": "Username or password cannot be empty"},
        401: {"description": "Invalid credentials or disabled account"},
        429: {"description": "Rate limit exceeded (10 requests/minute)"},
    },
)
def login(req: LoginRequest, _rate_limit: None = Depends(limiter_login)):
    clean_username = req.username.strip() if req.username else ""
    if not clean_username or not req.password:
        raise HTTPException(status_code=400, detail="Username and password cannot be empty")
    user = authenticate_user(clean_username, req.password)
    if not user:
        log_audit_event(
            action="login_failure",
            resource="auth",
            username=req.username,
            method="POST",
            endpoint="/auth/login",
            status="failure",
            details={"reason": "Invalid credentials or inactive account"},
        )
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["username"], user["role"])
    log_audit_event(
        action="login_success",
        resource="auth",
        username=user["username"],
        user_id=user["id"],
        method="POST",
        endpoint="/auth/login",
        status="success",
        details={"role": user["role"]},
    )
    return {"access_token": token, "token_type": "bearer"}

@app.get(
    "/auth/me",
    tags=["Authentication"],
    summary="Current User Profile",
    description="Authenticated endpoint. Returns decoded token claims and account information for the caller.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_me(user: dict = Depends(get_current_user)):
    return user


# ── User Management Endpoints (Admin & Self-Service) ─────────────────────────

@app.get(
    "/users",
    response_model=list[UserResponse],
    tags=["User Management"],
    summary="List All Users [Admin Only]",
    description="Role: Admin required. Returns all registered user accounts with roles and active status.",
    responses=RBAC_ADMIN_RESPONSES,
)
def get_all_users(_admin: dict = Depends(require_role("admin"))):
    """List all registered users. Admin only."""
    users = list_users()
    return [sanitize_user(u) for u in users]


@app.post(
    "/users",
    response_model=UserResponse,
    status_code=201,
    tags=["User Management"],
    summary="Create New User [Admin Only]",
    description="Role: Admin required. Creates a new user account with bcrypt password hashing and assigned role (`admin`, `engineer`, or `analyst`).",
    responses={
        **RBAC_ADMIN_RESPONSES,
        201: {"description": "User created successfully"},
        400: {"description": "Invalid username, role, or password length"},
        409: {"description": "Username already exists"},
    },
)
def create_new_user(
    req: UserCreate,
    _admin: dict = Depends(require_role("admin")),
    _rate_limit: None = Depends(limiter_admin),
):
    """Create a new user account with assigned role. Admin only."""
    clean_username = req.username.strip()
    if not clean_username:
        raise HTTPException(status_code=400, detail="Username cannot be empty.")
    if req.role not in ("admin", "engineer", "analyst"):
        raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'. Must be admin, engineer, or analyst.")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    user = create_user(clean_username, req.password, role=req.role)
    if not user:
        raise HTTPException(status_code=409, detail=f"Username '{clean_username}' already exists.")
    log_audit_event(
        action="user_created",
        resource="user",
        user=_admin,
        resource_id=str(user["id"]),
        method="POST",
        endpoint="/users",
        status="success",
        details={"created_username": clean_username, "assigned_role": req.role},
    )
    return sanitize_user(user)


@app.get(
    "/users/{user_id}",
    response_model=UserResponse,
    tags=["User Management"],
    summary="Get User Details [Admin or Self]",
    description="Role: Admin can view any user; other users can only view their own user profile.",
    responses={
        **COMMON_AUTH_RESPONSES,
        403: {"description": "Forbidden: Cannot access other users' data"},
        404: {"description": "User not found"},
    },
)
def get_user_details(user_id: int, current_user: dict = Depends(get_current_user)):
    """Retrieve user details. Admin can view any user; other users can only view themselves."""
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if current_user.get("role") != "admin" and current_user.get("sub") != user["username"]:
        raise HTTPException(status_code=403, detail="Cannot access other users' data")
    return sanitize_user(user)


@app.patch(
    "/users/{user_id}",
    response_model=UserResponse,
    tags=["User Management"],
    summary="Update User Role or Status [Admin Only]",
    description="Role: Admin required. Update user role or active status. Prevents privilege escalation, admin self-demotion, or self-lockout.",
    responses={
        **RBAC_ADMIN_RESPONSES,
        400: {"description": "Self-demotion or invalid role update rejected"},
        404: {"description": "User not found"},
    },
)
def modify_user(
    user_id: int,
    req: UserUpdate,
    current_user: dict = Depends(require_role("admin")),
    _rate_limit: None = Depends(limiter_admin),
):
    """Update role or active status. Admin only. Prevents privilege escalation and self-lockout."""
    target_user = get_user_by_id(user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    if req.role and req.role not in ("admin", "engineer", "analyst"):
        raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'. Must be admin, engineer, or analyst.")

    # Prevent self-demotion or self-disabling if sole active admin
    if target_user["username"] == current_user.get("sub") and (
        (req.role and req.role != "admin") or req.is_active is False
    ):
        active_admins = [u for u in list_users() if u["role"] == "admin" and u["is_active"] == 1]
        if len(active_admins) <= 1:
            raise HTTPException(status_code=400, detail="Cannot demote or disable the sole active administrator.")

    updated = update_user(user_id, role=req.role, is_active=req.is_active)
    log_audit_event(
        action="user_updated",
        resource="user",
        user=current_user,
        resource_id=str(user_id),
        method="PATCH",
        endpoint=f"/users/{user_id}",
        status="success",
        details={"role": req.role, "is_active": req.is_active},
    )
    return sanitize_user(updated)


@app.post(
    "/users/{user_id}/password",
    tags=["User Management"],
    summary="Reset User Password [Admin or Self]",
    description="Role: Users can change their own password (requiring current password); Admins can reset any user's password directly.",
    responses={
        **COMMON_AUTH_RESPONSES,
        400: {"description": "Password too short or current password incorrect"},
        403: {"description": "Forbidden: Cannot change password of another user"},
        404: {"description": "User not found"},
    },
)
def change_password(
    user_id: int,
    req: PasswordChangeRequest,
    current_user: dict = Depends(get_current_user),
    _rate_limit: None = Depends(limiter_admin),
):
    """Change or reset password. Users can change their own password (requires current password).
    Admin can reset any user's password directly."""
    target_user = get_user_by_id(user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")

    is_admin = current_user.get("role") == "admin"
    is_self = current_user.get("sub") == target_user["username"]

    if not is_admin and not is_self:
        raise HTTPException(status_code=403, detail="Cannot change password of another user.")

    if not is_admin:
        if not req.current_password:
            raise HTTPException(status_code=400, detail="Current password is required.")
        if not verify_password(req.current_password, target_user["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password incorrect.")

    update_password(user_id, req.new_password)
    log_audit_event(
        action="password_changed",
        resource="user",
        user=current_user,
        resource_id=str(user_id),
        method="POST",
        endpoint=f"/users/{user_id}/password",
        status="success",
        details={"target_username": target_user["username"], "is_admin_reset": is_admin and not is_self},
    )
    return {"status": "password_updated", "user_id": user_id}


@app.delete(
    "/users/{user_id}",
    tags=["User Management"],
    summary="Delete User Account [Admin Only]",
    description="Role: Admin required. Permanently removes a user account. Prevents administrators from deleting their own account.",
    responses={
        **RBAC_ADMIN_RESPONSES,
        400: {"description": "Cannot delete own account"},
        404: {"description": "User not found"},
    },
)
def remove_user(
    user_id: int,
    current_user: dict = Depends(require_role("admin")),
    _rate_limit: None = Depends(limiter_admin),
):
    """Delete a user account. Admin only. Cannot delete own account."""
    target_user = get_user_by_id(user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    if target_user["username"] == current_user.get("sub"):
        raise HTTPException(status_code=400, detail="Cannot delete your own account.")

    delete_user(user_id)
    log_audit_event(
        action="user_deleted",
        resource="user",
        user=current_user,
        resource_id=str(user_id),
        method="DELETE",
        endpoint=f"/users/{user_id}",
        status="success",
        details={"deleted_username": target_user["username"]},
    )
    return {"status": "deleted", "user_id": user_id}


# ── Ensemble ML endpoints ───────────────────────────────────────────────────

@app.post(
    "/predict_ensemble",
    tags=["Machine Learning"],
    summary="Predict Risk via Ensemble Model",
    description="Authenticated endpoint. Combines multiple machine learning algorithms for robust drilling hazard estimation.",
    responses={
        **COMMON_AUTH_RESPONSES,
        503: {"description": "Ensemble models unavailable"},
    },
)
def predict_ensemble_endpoint(req: RiskQuery, _user: dict = Depends(get_current_user)):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_ensemble(features)
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


class AnomalyDetectionRequest(BaseModel):
    point: Dict[str, Any]
    history: Optional[List[Dict[str, Any]]] = None


class AnomalyDetectionResponse(BaseModel):
    anomaly_score: float
    is_anomaly: bool
    severity: str
    flags: List[str]
    model_version: str


@app.post(
    "/ml/detect_anomaly",
    tags=["Machine Learning"],
    summary="Detect Real-Time Drilling Anomalies",
    description="Authenticated endpoint. Evaluates a real-time drilling telemetry frame with optional rolling history against the Isolation Forest anomaly detector.",
    responses=COMMON_AUTH_RESPONSES,
)
def detect_anomaly(req: AnomalyDetectionRequest, _user: dict = Depends(get_current_user)) -> AnomalyDetectionResponse:
    detector = get_anomaly_detector()

    # If history is provided, populate a local rolling engine
    if req.history and len(req.history) > 0:
        local_engine = RollingFeatureEngine(window_size=max(20, len(req.history) + 1))
        for hist_pt in req.history:
            local_engine.add_point(hist_pt)
        feat_dict = local_engine.add_point(req.point)
    else:
        feat_dict = _rolling_engine.compute_features(req.point)

    res = detector.predict(feat_dict)
    return AnomalyDetectionResponse(
        anomaly_score=res.anomaly_score,
        is_anomaly=res.is_anomaly,
        severity=res.severity,
        flags=res.flags,
        model_version=res.model_version,
    )


# ── Phase 4B: Hazard Prediction, Pressure & Central Risk Endpoints ───────────

class LostCirculationRequest(BaseModel):
    telemetry: Dict[str, Any]
    explain: bool = False


class LostCirculationResponse(BaseModel):
    probabilities: Dict[str, float]
    predicted_severity: str
    confidence: float
    model_version: str
    dataset_source: str
    is_demo: bool
    feature_availability: Dict[str, bool]
    top_factors: Optional[List[Dict[str, Any]]] = None


class KickPredictionRequest(BaseModel):
    telemetry: Dict[str, Any]
    explain: bool = False


class KickPredictionResponse(BaseModel):
    kick_probability: float
    is_kick_risk: bool
    indicators: List[str]
    model_version: str
    dataset_source: str
    is_demo: bool
    feature_contributions: Dict[str, float]
    top_factors: Optional[List[Dict[str, Any]]] = None


class StuckPipeRequest(BaseModel):
    telemetry: Dict[str, Any]
    historical_offset_events: Optional[List[Dict[str, Any]]] = None


class StuckPipeResponse(BaseModel):
    overall_risk: float
    mechanical_risk: float
    differential_risk: float
    packoff_risk: float
    historical_proximity: float
    risk_level: str
    indicators: List[str]
    model_version: str
    is_engineering_index: bool


class PressurePredictionRequest(BaseModel):
    telemetry: Dict[str, Any]


class PressurePredictionResponse(BaseModel):
    depth_m: float
    pore_pressure_ppg: float
    fracture_gradient_ppg: float
    mud_weight_ppg: float
    ecd_ppg: float
    kick_margin_ppg: float
    trip_margin_ppg: float
    fracture_margin_ppg: float
    model_version: str
    is_demo: bool


class CentralRiskRequest(BaseModel):
    stuck_pipe_risk: Optional[float] = None
    loss_probability: Optional[float] = None
    kick_probability: Optional[float] = None
    anomaly_score: Optional[float] = None
    historical_risk: Optional[float] = None
    weights: Optional[Dict[str, float]] = None
    top_factors: Optional[List[Dict[str, Any]]] = None
    model_versions: Optional[Dict[str, str]] = None


class DepthCorridorRequest(BaseModel):
    active_well_id: str
    current_depth_m: float
    lookahead_m: Optional[float] = 100.0
    formation: Optional[str] = None
    basin: Optional[str] = None


CorridorScanRequest = DepthCorridorRequest


@app.post(
    "/ml/predict_lost_circulation",
    tags=["Machine Learning", "Hazard & Risk"],
    summary="Predict Lost Circulation Severity [XGBoost 5-Class]",
    description="Authenticated endpoint. Evaluates telemetry using supervised XGBoost classifier predicting probabilities across None, Seepage, Partial, Severe, and Total loss with optional SHAP explainability.",
    responses=COMMON_AUTH_RESPONSES,
)
def predict_lost_circulation_endpoint(
    req: LostCirculationRequest,
    _user: dict = Depends(get_current_user),
) -> LostCirculationResponse:
    clf = get_loss_classifier()
    res = clf.predict(req.telemetry)

    top_factors = None
    if req.explain or res.predicted_severity in ("severe", "total") or res.probabilities.get("severe", 0.0) >= 0.30:
        try:
            import pandas as pd
            row_dict = {feat: float(req.telemetry.get(feat, 0.0)) for feat in clf.feature_names}
            X_df = pd.DataFrame([row_dict], columns=clf.feature_names)
            explainer = SHAPExplainer(clf.model, clf.feature_names)
            target_idx = 3 if res.predicted_severity in ("severe", "total") else None
            explanations = explainer.explain(X_df, target_class_idx=target_idx, top_k=6)
            top_factors = [e.to_dict() for e in explanations]
        except Exception as e:
            logger.warning("SHAP explanation error for lost circulation: %s", e)

    return LostCirculationResponse(
        probabilities=res.probabilities,
        predicted_severity=res.predicted_severity,
        confidence=res.confidence,
        model_version=res.model_version,
        dataset_source=res.dataset_source,
        is_demo=res.is_demo,
        feature_availability=res.feature_availability,
        top_factors=top_factors,
    )


@app.post(
    "/ml/predict_kick",
    tags=["Machine Learning", "Hazard & Risk"],
    summary="Predict Well Kick Risk [2-Stage PCA + XGBoost]",
    description="Authenticated endpoint. Two-stage detection: multivariate PCA projection followed by supervised XGBoost kick classifier with telemetry deviation indicators.",
    responses=COMMON_AUTH_RESPONSES,
)
def predict_kick_endpoint(
    req: KickPredictionRequest,
    _user: dict = Depends(get_current_user),
) -> KickPredictionResponse:
    detector = get_kick_detector()
    res = detector.predict(req.telemetry)

    top_factors = None
    if req.explain or res.is_kick_risk:
        try:
            import pandas as pd
            row_dict = {feat: float(req.telemetry.get(feat, 0.0)) for feat in detector.feature_names}
            X_df = pd.DataFrame([row_dict], columns=detector.feature_names)
            X_scaled = detector.scaler.transform(X_df)
            X_pca = detector.pca.transform(X_scaled)
            X_hybrid = np.hstack([X_scaled, X_pca])
            feature_labels = detector.feature_names + [f"PCA_Comp_{i+1}" for i in range(detector.pca.n_components_)]
            explainer = SHAPExplainer(detector.classifier, feature_labels)
            explanations = explainer.explain(X_hybrid, top_k=6)
            top_factors = [e.to_dict() for e in explanations]
        except Exception as e:
            logger.warning("SHAP explanation error for kick detection: %s", e)

    return KickPredictionResponse(
        kick_probability=res.kick_probability,
        is_kick_risk=res.is_kick_risk,
        indicators=res.indicators,
        model_version=res.model_version,
        dataset_source=res.dataset_source,
        is_demo=res.is_demo,
        feature_contributions=res.feature_contributions,
        top_factors=top_factors,
    )


@app.post(
    "/ml/stuck_pipe_risk",
    tags=["Machine Learning", "Hazard & Risk"],
    summary="Evaluate Stuck Pipe Risk Index [Mechanical + Differential + Pack-off]",
    description="Authenticated endpoint. Computes transparent multi-hazard engineering operational risk index across mechanical sticking, differential sticking, hole cleaning pack-off, and offset well proximity.",
    responses=COMMON_AUTH_RESPONSES,
)
def stuck_pipe_risk_endpoint(
    req: StuckPipeRequest,
    _user: dict = Depends(get_current_user),
) -> StuckPipeResponse:
    engine = get_stuck_pipe_engine()
    res = engine.evaluate(req.telemetry, req.historical_offset_events)
    return StuckPipeResponse(
        overall_risk=res.overall_risk,
        mechanical_risk=res.mechanical_risk,
        differential_risk=res.differential_risk,
        packoff_risk=res.packoff_risk,
        historical_proximity=res.historical_proximity,
        risk_level=res.risk_level,
        indicators=res.indicators,
        model_version=res.model_version,
        is_engineering_index=res.is_engineering_index,
    )


@app.post(
    "/ml/predict_pressure",
    tags=["Machine Learning", "Hazard & Risk"],
    summary="Predict Formation Pressure & Drilling Window",
    description="Authenticated endpoint. Predicts pore pressure, fracture gradient, and calculates operational margins (Kick margin, Trip margin, Fracture margin).",
    responses=COMMON_AUTH_RESPONSES,
)
def predict_pressure_endpoint(
    req: PressurePredictionRequest,
    _user: dict = Depends(get_current_user),
) -> PressurePredictionResponse:
    engine = get_pressure_engine()
    res = engine.predict(req.telemetry)
    return PressurePredictionResponse(
        depth_m=res.depth_m,
        pore_pressure_ppg=res.pore_pressure_ppg,
        fracture_gradient_ppg=res.fracture_gradient_ppg,
        mud_weight_ppg=res.mud_weight_ppg,
        ecd_ppg=res.ecd_ppg,
        kick_margin_ppg=res.kick_margin_ppg,
        trip_margin_ppg=res.trip_margin_ppg,
        fracture_margin_ppg=res.fracture_margin_ppg,
        model_version=res.model_version,
        is_demo=res.is_demo,
    )


@app.get(
    "/wells/{well_id}/pressure_profile",
    tags=["Machine Learning", "Hazard & Risk"],
    summary="Get Depth-Continuous Well Pressure Profile",
    description="Authenticated endpoint. Generates a depth-indexed operational pressure profile from surface to TD for drilling window visualization.",
    responses=COMMON_AUTH_RESPONSES,
)
def get_well_pressure_profile_endpoint(
    well_id: str,
    total_depth_m: Optional[float] = Query(3500.0, description="Total well depth in meters"),
    step_m: Optional[float] = Query(100.0, description="Depth resolution step in meters"),
    _user: dict = Depends(get_current_user),
):
    engine = get_pressure_engine()
    profile = engine.generate_profile(well_id, total_depth_m=total_depth_m, step_m=step_m)
    return profile.to_dict()


@app.post(
    "/risk/evaluate",
    tags=["Hazard & Risk"],
    summary="Evaluate Composite Operational Risk",
    description="Authenticated endpoint. Central risk engine combining stuck pipe index, loss probability, kick probability, anomaly score, and historical offset risk with configurable weights.",
    responses=COMMON_AUTH_RESPONSES,
)
def evaluate_risk_endpoint(
    req: CentralRiskRequest,
    _user: dict = Depends(get_current_user),
):
    engine = get_central_risk_engine()
    res = engine.evaluate(
        stuck_pipe_risk=req.stuck_pipe_risk,
        loss_probability=req.loss_probability,
        kick_probability=req.kick_probability,
        anomaly_score=req.anomaly_score,
        historical_risk=req.historical_risk,
        weights=req.weights,
        top_factors=req.top_factors,
        model_versions=req.model_versions,
    )
    return res.to_dict()


@app.post(
    "/risk/evaluate_depth_corridor",
    tags=["Hazard & Risk"],
    summary="Ahead-of-Bit Depth Corridor Risk Assessment [100m Lookahead]",
    description="Authenticated endpoint. Identifies historical offset hazards in the depth corridor ahead of the drilling bit [current_depth, current_depth + lookahead_m].",
    responses=COMMON_AUTH_RESPONSES,
)
def evaluate_depth_corridor_endpoint(
    req: DepthCorridorRequest,
    _user: dict = Depends(get_current_user),
):
    engine = get_central_risk_engine()
    res = engine.evaluate_depth_corridor(
        active_well_id=req.active_well_id,
        current_depth_m=req.current_depth_m,
        lookahead_m=req.lookahead_m or 100.0,
        formation=req.formation,
        basin=req.basin,
    )
    return res.to_dict()


@app.post(
    "/realtime/alerts/corridor",
    tags=["Realtime Operations", "Hazard & Risk"],
    summary="Ahead-of-Bit Depth Lookahead Early Warning Corridor [Phase 8]",
    description="Authenticated endpoint. Scans [D, D + lookahead_m] ahead of the active bit for historical hazards from offset wells, applying stratigraphic formation equivalence, multi-event clustering, transparent scoring, and alert lifecycle management.",
    responses=COMMON_AUTH_RESPONSES,
)
def realtime_alerts_corridor_endpoint(
    req: DepthCorridorRequest,
    _user: dict = Depends(get_current_user),
):
    engine = get_central_risk_engine()
    res = engine.evaluate_depth_corridor(
        active_well_id=req.active_well_id,
        current_depth_m=req.current_depth_m,
        lookahead_m=req.lookahead_m or 100.0,
        formation=req.formation,
        basin=req.basin,
    )
    return res.to_dict()




# ── Report Generation endpoints ─────────────────────────────────────────────
from fastapi.responses import FileResponse
import tempfile

@app.post(
    "/reports/generate",
    tags=["Reports & Analytics"],
    summary="Generate Pre-Drill PDF Report [Engineer/Admin]",
    description="Role: Engineer or Admin required. Runs full location assessment and generates a formatted pre-drill hazard assessment PDF report.",
    responses={
        **RBAC_ENGINEER_RESPONSES,
        200: {
            "description": "Pre-drill hazard report PDF stream",
            "content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}},
        },
    },
)
def generate_report(
    req: LocationQuery,
    _user: dict = Depends(require_role("admin", "engineer")),
    _rate_limit: None = Depends(limiter_expensive),
):
    # Run assessment
    assessment_data = assess_location(req, _user=_user)

    # Generate PDF in a temporary file
    temp_dir = tempfile.mkdtemp()
    output_path = os.path.join(temp_dir, "assessment_report.pdf")

    generate_assessment_report(assessment_data, output_path)

    log_audit_event(
        action="report_generated",
        resource="report",
        user=_user,
        method="POST",
        endpoint="/reports/generate",
        status="success",
        details={"lat": req.lat, "lon": req.lon, "radius_km": req.radius_km},
    )

    return FileResponse(
        path=output_path,
        filename="nwis_assessment_report.pdf",
        media_type="application/pdf"
    )


# ── Audit & Observability Endpoints (Admin Only) ─────────────────────────────

@app.get(
    "/audit/logs",
    tags=["Audit & Observability"],
    summary="Query Audit Logs [Admin Only]",
    description="Role: Admin required. Query immutable, tamper-evident security and operational audit trail.",
    responses=RBAC_ADMIN_RESPONSES,
)
def query_audit_logs(
    limit: int = 100,
    action: Optional[str] = None,
    username: Optional[str] = None,
    _admin: dict = Depends(require_role("admin")),
):
    """Admin-only query of append-only audit trail."""
    return get_audit_logs(limit=min(limit, 500), action=action, username=username)


@app.get(
    "/metrics",
    tags=["Audit & Observability"],
    summary="Operational Metrics Summary [Admin Only]",
    description="Role: Admin required. Returns API request counters, latency percentiles, error rates, and system uptime.",
    responses=RBAC_ADMIN_RESPONSES,
)
def metrics_endpoint(_admin: dict = Depends(require_role("admin"))):
    """Admin-only observability metrics summary."""
    return get_metrics_summary()


# ── SIH Presentation & Jury Demo Endpoints ──────────────────────────────────

class DemoStepRequest(BaseModel):
    step: Optional[int] = None


class DemoActionRequest(BaseModel):
    action_id: str = "REC-HIST-001"
    notes: Optional[str] = ""
    acknowledged_by: Optional[str] = None


@app.get(
    "/demo/state",
    tags=["SIH Presentation & Jury Demo"],
    summary="Get SIH Demo State",
    description="Returns current deterministic state of the 10-step SIH jury presentation flow.",
)
def get_demo_state(_user: dict = Depends(get_current_user)):
    """Returns the current state of the SIH presentation demo machine."""
    machine = get_demo_state_machine()
    return machine.get_state()


@app.post(
    "/demo/step",
    tags=["SIH Presentation & Jury Demo"],
    summary="Step SIH Demo [Advancing or Jumping]",
    description="Advances to the next state or jumps to a specific step index (0 to 10).",
)
def step_demo(req: Optional[DemoStepRequest] = None, _user: dict = Depends(get_current_user)):
    """Advances or seeks the SIH presentation demo state."""
    machine = get_demo_state_machine()
    target_step = req.step if req else None
    state = machine.step(target_step)
    log_audit_event(
        action="demo_stepped",
        resource="demo_state_machine",
        user=_user,
        method="POST",
        endpoint="/demo/step",
        status="success",
        details={"step": state.current_step, "state": state.state.value},
    )
    return state


@app.post(
    "/demo/reset",
    tags=["SIH Presentation & Jury Demo"],
    summary="Reset SIH Demo State",
    description="Resets the demo state machine back to IDLE (step 0).",
)
def reset_demo(_user: dict = Depends(get_current_user)):
    """Resets demo state machine back to IDLE."""
    machine = get_demo_state_machine()
    state = machine.reset()
    log_audit_event(
        action="demo_reset",
        resource="demo_state_machine",
        user=_user,
        method="POST",
        endpoint="/demo/reset",
        status="success",
        details={"step": 0, "state": "IDLE"},
    )
    return state


@app.post(
    "/demo/action",
    tags=["SIH Presentation & Jury Demo"],
    summary="Acknowledge Recommendation Action [Decision Support Only]",
    description="Simulates operator reviewing and acknowledging a decision-support recommendation. Autonomous rig actuation is strictly prohibited.",
)
def demo_action(req: DemoActionRequest, _user: dict = Depends(get_current_user)):
    """Records operator acknowledgement of a decision-support recommendation."""
    user_name = req.acknowledged_by or _user.get("username", "engineer")
    machine = get_demo_state_machine()
    state = machine.acknowledge_action(action_id=req.action_id, notes=req.notes or "", user=user_name)
    log_audit_event(
        action="demo_action_acknowledged",
        resource="demo_state_machine",
        user=_user,
        method="POST",
        endpoint="/demo/action",
        status="success",
        details={"action_id": req.action_id, "user": user_name},
    )
    return state


