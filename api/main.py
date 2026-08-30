from fastapi import FastAPI, File, UploadFile, BackgroundTasks, HTTPException
from pydantic import BaseModel
import os
import shutil
from typing import List, Optional
import pandas as pd

# Import our modules
from ingestion.router import process_document
from extraction.llm_extract import process_raw_json
from graph.loader import load_well_to_graph
from graph.offset_edges import compute_offset_edges
from search.faiss_index import FAISSIndex, build_index_from_structured
from geo.map_view import (generate_offset_map, get_nearby_well_ids,
                          compute_offset_stats)
from ml.train_rf import predict_risk, train_risk_model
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
# NEW — Location-Aware Risk Assessment
# Merges Map + Risk: auto-discovers nearby wells & computes offset stats
# ─────────────────────────────────────────────────────────────────────────────

@app.post("/assess_location")
def assess_location(req: LocationQuery):
    """
    Unified location assessment endpoint.

    1. Finds nearby wells within radius_km of (lat, lon)
    2. Generates a Folium map
    3. Computes offset stats from those wells' events
    4. Runs ML risk prediction using computed features + user-supplied total_depth
    5. Returns everything together
    """
    # Step 1-2: generate map + get nearby wells
    m, nearby_wells = generate_offset_map(req.lat, req.lon, req.radius_km)
    map_html = m.get_root().render()

    # Step 3: compute offset statistics from real nearby data
    stats = compute_offset_stats(nearby_wells)

    # Step 4: run ML prediction (graceful if model not trained yet)
    features = {
        "total_depth":       req.total_depth,
        "num_offset_wells":  stats["num_offset_wells"],
        "num_offset_kicks":  stats["num_offset_kicks"],
        "num_offset_losses": stats["num_offset_losses"],
        "avg_offset_npt":    stats["avg_offset_npt"],
    }

    risk_prediction = predict_risk(features)

    # If model not trained, provide a rule-based fallback
    if "error" in risk_prediction:
        # Simple heuristic: if any kicks or >2 losses among nearby wells → High
        has_kicks = stats["num_offset_kicks"] > 0
        many_losses = stats["num_offset_losses"] > 2
        risk_prediction = {
            "high_risk_probability": None,
            "predicted_npt_hours":   None,
            "risk_category":         "High" if (has_kicks or many_losses) else "Low",
            "note": "ML model not trained yet — using rule-based heuristic.",
        }

    # Sanitize nearby wells for JSON response (remove npt_list internal field)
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
    }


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
