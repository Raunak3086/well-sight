from fastapi import FastAPI, File, UploadFile, BackgroundTasks, HTTPException, WebSocket, WebSocketDisconnect, Depends, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import asyncio
import json as json_module
import os
import shutil
import time
from pathlib import Path
from uuid import uuid4
from typing import List, Optional
import pandas as pd

# Import our modules
from ingestion.router import process_document
from extraction.llm_extract import process_raw_json
from graph.loader import load_well_to_graph
from graph.offset_edges import compute_offset_edges
from search.faiss_index import FAISSIndex, build_index_from_structured
from geo.map_view import (generate_offset_map, get_nearby_well_ids,
                          compute_offset_stats, validate_location)
from ml.train_rf import predict_risk, train_risk_model, FEATURE_COLUMNS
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
from api.metrics import record_request, get_metrics_summary
from utils.llm_client import client, MODEL
from realtime.simulator import DrillingSimulator
from realtime.alert_engine import AlertEngine
from fastapi.middleware.cors import CORSMiddleware
from api.job_store import JobStore
import re

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_UPLOAD_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "100")) * 1024 * 1024
ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".csv"}

app = FastAPI(title="NWIS API")

# ── CORS Hardening (Stage 11) ────────────────────────────────────────────────
def _get_cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ALLOWED_ORIGINS", "")
    if raw.strip():
        return [origin.strip() for origin in raw.split(",") if origin.strip()]
    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With", "X-Correlation-ID"],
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


def set_pipeline_status(doc_id: str, status: dict) -> None:
    """Update cache and durable status together."""
    persisted = job_store.set(doc_id, status)
    pipeline_status[doc_id] = persisted

# Initialize search index (graceful cold-start)
search_index = FAISSIndex()
search_index.load()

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


# ── Background pipeline ─────────────────────────────────────────────────────

def pipeline_task(file_path: str, doc_id: str):
    """Background task to run full ingestion pipeline on a new document."""
    print(f"[Pipeline] Starting for {file_path}")
    set_pipeline_status(doc_id, {"status": "processing", "stage": "Parsing Document", "progress": 0.1})
    structured_dir = os.path.join(BASE_DIR, "data", "structured")

    try:
        raw_res = process_document(file_path)
    except Exception as e:
        print(f"[Pipeline] FAILED at ingestion stage: {e}")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Parsing Document", "error": f"Ingestion stage failed: {e}", "progress": 0.0})
        return
    if not raw_res:
        print("[Pipeline] FAILED: process_document returned None.")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Parsing Document", "error": "process_document returned None.", "progress": 0.0})
        return

    raw_path = os.path.join(
        BASE_DIR, "data", "structured", f"{raw_res['doc_id']}_raw.json")

    set_pipeline_status(doc_id, {"status": "extracting", "stage": "LLM Data Extraction", "progress": 0.3})
    try:
        struct_res = process_raw_json(raw_path, output_dir=structured_dir)
    except Exception as e:
        print(f"[Pipeline] FAILED at LLM extraction stage: {e}")
        set_pipeline_status(doc_id, {"status": "error", "stage": "LLM Data Extraction", "error": f"LLM extraction failed: {e}", "progress": 0.3})
        return
    if not struct_res:
        print("[Pipeline] FAILED: LLM extraction returned None.")
        set_pipeline_status(doc_id, {"status": "error", "stage": "LLM Data Extraction", "error": "LLM extraction returned None.", "progress": 0.3})
        return

    set_pipeline_status(doc_id, {"status": "loading", "stage": "Loading to Graph DB", "progress": 0.5})
    try:
        load_well_to_graph(struct_res)
    except Exception as e:
        print(f"[Pipeline] FAILED at graph loading stage: {e}")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Loading to Graph DB", "error": f"Graph loading failed: {e}", "progress": 0.5})
        return

    try:
        compute_offset_edges()
    except Exception as e:
        print(f"[Pipeline] FAILED at offset edges stage: {e}")

    set_pipeline_status(doc_id, {"status": "indexing", "stage": "Updating Vector Index", "progress": 0.7})
    try:
        build_index_from_structured(directory=structured_dir)
        search_index.load()
    except Exception as e:
        print(f"[Pipeline] FAILED at FAISS index stage: {e}")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Updating Vector Index", "error": f"FAISS indexing failed: {e}", "progress": 0.7})
        return

    set_pipeline_status(doc_id, {"status": "training", "stage": "Training Risk Model", "progress": 0.9})
    try:
        build_feature_table()
        train_risk_model()
        try:
            from ml.ensemble import train_ensemble
            train_ensemble()
        except Exception as e:
            print(f"[Pipeline] Ensemble training failed (non-fatal): {e}")
    except Exception as e:
        print(f"[Pipeline] FAILED at ML training stage: {e}")
        set_pipeline_status(doc_id, {"status": "error", "stage": "Training Risk Model", "error": f"ML training failed: {e}", "progress": 0.9})
        return

    set_pipeline_status(doc_id, {"status": "done", "stage": "Pipeline Complete", "progress": 1.0})
    print(f"[Pipeline] Finished for {file_path}")


# ── Endpoints ────────────────────────────────────────────────────────────────

@app.get("/")
def read_root():
    return {"status": "NWIS API is running. Please interact via the Streamlit frontend."}


@app.get("/health")
def health_check():
    """Liveness endpoint that never requires Neo4j, LLM, or model files."""
    return {"status": "ok", "service": "nwis-api"}


@app.get("/ready")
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

@app.get("/pipeline_status/{doc_id}")
def get_pipeline_status(doc_id: str, _user: dict = Depends(get_current_user)):
    status = pipeline_status.get(doc_id) or job_store.get(doc_id)
    if status is None:
        raise HTTPException(status_code=404, detail="Status not found for given document")
    pipeline_status[doc_id] = status
    return status

@app.post("/ingest")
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


@app.get("/ingestion/history")
def get_ingestion_history(limit: int = 20, _user: dict = Depends(get_current_user)):
    """Returns the most recent pipeline job records for display in the UI."""
    jobs = job_store.list_recent(limit)
    return {"history": jobs}


@app.get("/wells/nearby")
def get_nearby_wells(lat: float, lon: float, radius_km: float = 10.0, _user: dict = Depends(get_current_user)):
    try:
        validate_location(lat, lon, radius_km)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    m, wells = generate_offset_map(lat, lon, radius_km)
    return {"wells": wells, "map_html": m.get_root().render()}


@app.get("/wells/{well_id}")
def get_well_by_id(well_id: str, _user: dict = Depends(get_current_user)):
    """Retrieve a single well and its related data by well_id."""
    from graph.loader import get_driver
    driver = get_driver()
    try:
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
        if not record:
            raise HTTPException(status_code=404, detail=f"Well '{well_id}' not found")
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
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch well: {e}")
    finally:
        driver.close()


# ─────────────────────────────────────────────────────────────────────────────
# Location-Aware Risk Assessment (ENHANCED)
# Merges Map + Risk: auto-discovers nearby wells & computes enriched offset stats
# ─────────────────────────────────────────────────────────────────────────────

@app.post("/assess_location")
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

@app.post("/chat")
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
        # Build structured excerpt overview as answer
        formatted_excerpts = []
        for i, ex in enumerate(excerpts, 1):
            formatted_excerpts.append(
                f"**Excerpt {i} — {ex['source_label']}** (Distance: {ex['similarity_distance']}):\n"
                f"> \"{ex['text']}\""
            )
        direct_answer = "\n\n".join(formatted_excerpts)

        return {
            "answer": direct_answer,
            "excerpts": excerpts,
            "sources": unique_sources,
            "scope": scope_label,
            "mode": "hybrid_retrieval_reranked",
            "llm_explained": False
        }

    # Optional Mode: LLM Plain-Language Explanation
    system_prompt = (
        "You are a drilling expert assistant. "
        "Provide a clear, plain-language explanation answering the user's question "
        "based strictly on the provided report excerpts. Always cite specific wells or reports."
    )
    prompt = f"Context:\n{context}\n\nQuestion: {query_clean}"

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


# ── Existing endpoints (backward compatible) ────────────────────────────────

@app.post("/predict_risk")
def predict_risk_endpoint(req: RiskQuery, _user: dict = Depends(get_current_user)):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_risk(features)
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


@app.get("/model/feature_importances")
def get_feature_importances(_user: dict = Depends(get_current_user)):
    fi_path = os.path.join(BASE_DIR, "data", "models", "feature_importances.csv")
    if not os.path.exists(fi_path):
        raise HTTPException(
            status_code=503,
            detail="Feature importances not available. Train the model first.")
    df = pd.read_csv(fi_path)
    return df.to_dict(orient="records")


# ─────────────────────────────────────────────────────────────────────────────
# REAL-TIME DRILLING SIMULATION & ALERTS
# Fulfills PS-26121 requirement (vi): real-time alerts & recommendations
# ─────────────────────────────────────────────────────────────────────────────

# Global simulator and alert engine instances
_simulator: Optional[DrillingSimulator] = None
_alert_engine = AlertEngine()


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


@app.post("/realtime/start")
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
            print(f"Warning: Could not load offset baselines: {e}")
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


@app.post("/realtime/stop")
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


@app.get("/realtime/snapshot")
def get_snapshot(_user: dict = Depends(get_current_user)):
    """Returns a single current data point from the simulator."""
    if not _simulator or not getattr(_simulator, "running", False):
        raise HTTPException(status_code=400, detail="Simulator not started.")
    point = _simulator.get_snapshot()
    alerts = _alert_engine.evaluate(point)
    return {
        "data": point,
        "alerts": [a.to_dict() for a in alerts],
    }


@app.websocket("/ws/realtime")
async def websocket_realtime(websocket: WebSocket, token: Optional[str] = Query(None)):
    """WebSocket endpoint for streaming real-time drilling data with alerts.
    Clients receive JSON messages at the simulator's configured interval."""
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

    await websocket.accept()
    if not _simulator or not getattr(_simulator, "running", False):
        await websocket.send_json({"error": "Simulator not started. POST /realtime/start first."})
        await websocket.close()
        return

    try:
        async for point in _simulator.stream():
            alerts = _alert_engine.evaluate(point)
            message = {
                "type": "drilling_data",
                "data": point,
                "alerts": [a.to_dict() for a in alerts],
                "active_alert_count": len(_alert_engine.get_active_alerts()),
            }
            await websocket.send_json(message)
    except WebSocketDisconnect:
        print("WebSocket client disconnected")
    except Exception as e:
        print(f"WebSocket error: {e}")


@app.get("/sse/realtime")
async def sse_realtime(_user: dict = Depends(get_current_user)):
    """Server-Sent Events endpoint for real-time drilling data.
    Alternative to WebSocket for clients that don't support WS."""
    if not _simulator or not getattr(_simulator, "running", False):
        raise HTTPException(status_code=400, detail="Simulator not started.")

    async def event_generator():
        async for point in _simulator.stream():
            alerts = _alert_engine.evaluate(point)
            data = json_module.dumps({
                "data": point,
                "alerts": [a.to_dict() for a in alerts],
            })
            yield f"data: {data}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/alerts/active")
def get_active_alerts(_user: dict = Depends(get_current_user)):
    """Returns all currently active alerts."""
    return _alert_engine.get_active_alerts()


@app.get("/alerts/history")
def get_alert_history(limit: int = 50, _user: dict = Depends(get_current_user)):
    """Returns recent alert history."""
    return _alert_engine.get_alert_history(limit)


@app.post("/alerts/{alert_id}/dismiss")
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
# DEPTH-FORMATION CORRELATION
# Fulfills PS-26121 requirement (iv): correlate geological/drilling/reservoir
# data across wells based on depth and formation
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/wells/correlation")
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
    driver = get_driver()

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

    wells = []
    try:
        with driver.session() as session:
            result = session.run(query, lat=lat, lon=lon, radius_m=radius_m)
            for r in result:
                well_data = r.data()
                # Sort formations by top depth
                well_data["formations"] = sorted(
                    [f for f in well_data["formations"] if f.get("name")],
                    key=lambda f: f.get("top_depth_m", 0) or 0
                )
                # Sort events by depth
                well_data["events"] = sorted(
                    [e for e in well_data["events"] if e.get("type")],
                    key=lambda e: e.get("depth_m", 0) or 0
                )
                # Sort casings by depth
                well_data["casings"] = sorted(
                    [c for c in well_data["casings"] if c.get("type")],
                    key=lambda c: c.get("depth_m", 0) or 0
                )
                wells.append(well_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Graph query failed: {e}")
    finally:
        driver.close()

    # Compute maximum depth for alignment
    max_depth = max((w.get("total_depth_m") or 0 for w in wells), default=3000)

    return {
        "wells": wells,
        "max_depth_m": max_depth,
        "well_count": len(wells),
    }


# ─────────────────────────────────────────────────────────────────────────────
# KNOWLEDGE REPOSITORY BROWSER
# Fulfills PS-26121 requirement (iii): searchable knowledge repository
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/knowledge/browse")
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
    driver = get_driver()

    # Build dynamic query based on filters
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
        with driver.session() as session:
            result = session.run(query, **params)
            for r in result:
                records.append(r.data())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {e}")
    finally:
        driver.close()

    return {"records": records, "total": len(records)}


@app.get("/knowledge/event_types")
def get_event_types(_user: dict = Depends(get_current_user)):
    """Returns all distinct event types in the knowledge base."""
    from graph.loader import get_driver
    driver = get_driver()

    query = """
    MATCH (e:Event)
    RETURN DISTINCT e.type AS event_type, count(e) AS count
    ORDER BY count DESC
    """
    types = []
    try:
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                types.append(r.data())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {e}")
    finally:
        driver.close()

    return types


@app.get("/knowledge/formations")
def get_formations(_user: dict = Depends(get_current_user)):
    """Returns all distinct formations in the knowledge base."""
    from graph.loader import get_driver
    driver = get_driver()

    query = """
    MATCH (f:Formation)
    RETURN DISTINCT f.name AS name, f.lithology AS lithology,
           count(f) AS occurrences
    ORDER BY occurrences DESC
    """
    formations = []
    try:
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                formations.append(r.data())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {e}")
    finally:
        driver.close()

    return formations


# ── Auth endpoints ──────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str

@app.post("/auth/login")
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

@app.get("/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    return user


# ── User Management Endpoints (Admin & Self-Service) ─────────────────────────

@app.get("/users", response_model=list[UserResponse])
def get_all_users(_admin: dict = Depends(require_role("admin"))):
    """List all registered users. Admin only."""
    users = list_users()
    return [sanitize_user(u) for u in users]


@app.post("/users", response_model=UserResponse, status_code=201)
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


@app.get("/users/{user_id}", response_model=UserResponse)
def get_user_details(user_id: int, current_user: dict = Depends(get_current_user)):
    """Retrieve user details. Admin can view any user; other users can only view themselves."""
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if current_user.get("role") != "admin" and current_user.get("sub") != user["username"]:
        raise HTTPException(status_code=403, detail="Cannot access other users' data")
    return sanitize_user(user)


@app.patch("/users/{user_id}", response_model=UserResponse)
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


@app.post("/users/{user_id}/password")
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


@app.delete("/users/{user_id}")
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

@app.post("/predict_ensemble")
def predict_ensemble_endpoint(req: RiskQuery, _user: dict = Depends(get_current_user)):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_ensemble(features)
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


# ── Report Generation endpoints ─────────────────────────────────────────────
from fastapi.responses import FileResponse
import tempfile

@app.post("/reports/generate")
def generate_report(
    req: LocationQuery,
    _user: dict = Depends(get_current_user),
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

@app.get("/audit/logs")
def query_audit_logs(
    limit: int = 100,
    action: Optional[str] = None,
    username: Optional[str] = None,
    _admin: dict = Depends(require_role("admin")),
):
    """Admin-only query of append-only audit trail."""
    return get_audit_logs(limit=min(limit, 500), action=action, username=username)


@app.get("/metrics")
def metrics_endpoint(_admin: dict = Depends(require_role("admin"))):
    """Admin-only observability metrics summary."""
    return get_metrics_summary()
