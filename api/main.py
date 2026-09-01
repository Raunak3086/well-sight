from fastapi import FastAPI, File, UploadFile, BackgroundTasks, HTTPException
from pydantic import BaseModel
import os
import shutil
from typing import List, Optional
import pandas as pd

# Import our modules
from ingestion.router import process_document
from extraction.llm_extract import process_raw_json
from graph.loader import load_well_to_graph, ensure_indexes
from graph.offset_edges import compute_offset_edges
from search.faiss_index import FAISSIndex, build_index_from_structured
from geo.map_view import (generate_offset_map, get_nearby_well_ids,
                          compute_offset_stats)
from ml.train_rf import predict_risk, train_risk_model, FEATURE_COLUMNS
from ml.build_features import build_feature_table
from openai import OpenAI
from dotenv import load_dotenv

# Load .env from the project root directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

app = FastAPI(title="NWIS API")

# ── LLM provider setup ──────────────────────────────────────────────────────
LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "ollama").lower()

if LLM_PROVIDER == "openai":
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
    MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
else:
    client = OpenAI(
        base_url=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1"),
        api_key="ollama"
    )
    MODEL = os.environ.get("OLLAMA_MODEL", "llama3.1")

# Initialize search index (graceful cold-start)
search_index = FAISSIndex()
search_index.load()

# Ensure Neo4j indexes on startup
try:
    ensure_indexes()
except Exception:
    pass  # Graceful if Neo4j not available yet


# ── Pydantic models ─────────────────────────────────────────────────────────

class RAGQuery(BaseModel):
    query: str
    # Optional location scoping — when provided, results are filtered to
    # only wells within radius_km of (lat, lon).
    lat: Optional[float] = None
    lon: Optional[float] = None
    radius_km: Optional[float] = None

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
    # New user-provided inputs for enhanced risk prediction
    target_formation: Optional[str] = None
    planned_mud_weight_ppg: Optional[float] = None
    well_trajectory: Optional[str] = None          # vertical/directional/horizontal/ERD
    num_casing_strings: Optional[int] = None


# ── Background pipeline ─────────────────────────────────────────────────────

def pipeline_task(file_path: str):
    """Background task to run full ingestion pipeline on a new document."""
    print(f"[Pipeline] Starting for {file_path}")
    structured_dir = os.path.join(BASE_DIR, "data", "structured")

    try:
        raw_res = process_document(file_path)
    except Exception as e:
        print(f"[Pipeline] FAILED at ingestion stage: {e}")
        return
    if not raw_res:
        print("[Pipeline] FAILED: process_document returned None.")
        return

    raw_path = os.path.join(
        BASE_DIR, "data", "structured", f"{raw_res['doc_id']}_raw.json")

    try:
        struct_res = process_raw_json(raw_path, output_dir=structured_dir)
    except Exception as e:
        print(f"[Pipeline] FAILED at LLM extraction stage: {e}")
        return
    if not struct_res:
        print("[Pipeline] FAILED: LLM extraction returned None.")
        return

    try:
        load_well_to_graph(struct_res)
    except Exception as e:
        print(f"[Pipeline] FAILED at graph loading stage: {e}")

    try:
        compute_offset_edges()
    except Exception as e:
        print(f"[Pipeline] FAILED at offset edges stage: {e}")

    try:
        build_index_from_structured(directory=structured_dir)
        search_index.load()
    except Exception as e:
        print(f"[Pipeline] FAILED at FAISS index stage: {e}")

    try:
        build_feature_table()
        train_risk_model()
    except Exception as e:
        print(f"[Pipeline] FAILED at ML training stage: {e}")

    print(f"[Pipeline] Finished for {file_path}")


# ── Endpoints ────────────────────────────────────────────────────────────────

@app.get("/")
def read_root():
    return {"status": "NWIS API is running. Please interact via the Streamlit frontend."}

@app.post("/ingest")
async def ingest_document(background_tasks: BackgroundTasks,
                          file: UploadFile = File(...)):
    uploads_dir = os.path.join(BASE_DIR, "data", "raw_uploads")
    os.makedirs(uploads_dir, exist_ok=True)
    file_path = os.path.join(uploads_dir, file.filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    background_tasks.add_task(pipeline_task, file_path)
    return {"message": f"Document {file.filename} received and pipeline started in background."}


@app.get("/wells/nearby")
def get_nearby_wells(lat: float, lon: float, radius_km: float = 10.0):
    m, wells = generate_offset_map(lat, lon, radius_km)
    return {"wells": wells, "map_html": m.get_root().render()}


# ─────────────────────────────────────────────────────────────────────────────
# Location-Aware Risk Assessment (ENHANCED)
# Merges Map + Risk: auto-discovers nearby wells & computes enriched offset stats
# ─────────────────────────────────────────────────────────────────────────────

@app.post("/assess_location")
def assess_location(req: LocationQuery):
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
def chat_rag(req: RAGQuery):
    if not search_index.metadata:
        raise HTTPException(
            status_code=503,
            detail="Search index is empty. Please ingest some documents first.")

    # Determine if we should scope to nearby wells
    filter_ids = None
    scope_label = "all wells"
    if req.lat is not None and req.lon is not None and req.radius_km is not None:
        filter_ids = get_nearby_well_ids(req.lat, req.lon, req.radius_km)
        scope_label = f"wells within {req.radius_km} km of ({req.lat}, {req.lon})"
        if not filter_ids:
            return {
                "answer": f"No wells found within {req.radius_km} km of the given coordinates.",
                "sources": [],
                "scope": scope_label
            }

    results = search_index.search(req.query, k=3, filter_well_ids=filter_ids)

    if not results:
        return {
            "answer": "No relevant documents found for your query in the specified area.",
            "sources": [],
            "scope": scope_label
        }

    context = ""
    sources = []
    for r in results:
        meta = r["metadata"]
        context += f"From well {meta['well_id']} ({meta['source_type']}):\n{meta['text']}\n\n"
        sources.append(meta['well_id'])

    system_prompt = ("You are a drilling expert assistant. "
                     "Answer the user's question based ONLY on the provided context.")
    prompt = f"Context:\n{context}\n\nQuestion: {req.query}"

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
        "answer":  answer,
        "sources": list(set(sources)),
        "scope":   scope_label,
    }


# ── Existing endpoints (backward compatible) ────────────────────────────────

@app.post("/predict_risk")
def predict_risk_endpoint(req: RiskQuery):
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_risk(features)
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


@app.get("/model/feature_importances")
def get_feature_importances():
    fi_path = os.path.join(BASE_DIR, "data", "models", "feature_importances.csv")
    if not os.path.exists(fi_path):
        raise HTTPException(
            status_code=503,
            detail="Feature importances not available. Train the model first.")
    df = pd.read_csv(fi_path)
    return df.to_dict(orient="records")
