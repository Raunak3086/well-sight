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
from geo.map_view import generate_offset_map
from ml.train_rf import predict_risk, train_risk_model
from ml.build_features import build_feature_table
from openai import OpenAI
from dotenv import load_dotenv

# Load .env from the project root directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

app = FastAPI(title="NWIS API")

# ── LLM provider setup (FIX #2) ─────────────────────────────────────────────
LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "ollama").lower()

if LLM_PROVIDER == "openai":
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
    MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
else:  # default: ollama
    client = OpenAI(
        base_url=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1"),
        api_key="ollama"
    )
    MODEL = os.environ.get("OLLAMA_MODEL", "llama3.1")

# Initialize search index (graceful cold-start — no crash if files absent)
search_index = FAISSIndex()
search_index.load()


# ── Pydantic models ──────────────────────────────────────────────────────────
class RAGQuery(BaseModel):
    query: str

class RiskQuery(BaseModel):
    total_depth: float
    num_offset_wells: int
    num_offset_kicks: int
    num_offset_losses: int
    avg_offset_npt: float


# ── Background pipeline (FIX #4, #15) ───────────────────────────────────────
def pipeline_task(file_path: str):
    """Background task to run full ingestion pipeline on a new document.
    FIX #4:  uses absolute paths resolved from BASE_DIR.
    FIX #15: each stage is wrapped independently so failures are logged and
             do not silently swallow downstream stages.
    """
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
    # FIX #13: resolve upload dir from BASE_DIR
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


@app.post("/chat")
def chat_rag(req: RAGQuery):
    # FIX #16: return proper HTTP 503 instead of a 200 with an error body
    if not search_index.metadata:
        raise HTTPException(
            status_code=503,
            detail="Search index is empty. Please ingest some documents first.")

    results = search_index.search(req.query, k=3)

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
        # FIX #16: proper 502 instead of 200 with error string
        raise HTTPException(status_code=502,
                            detail=f"LLM request failed: {e}")

    return {"answer": answer, "sources": list(set(sources))}


@app.post("/predict_risk")
def predict_risk_endpoint(req: RiskQuery):
    # FIX #9: model_dump() is Pydantic V2; .dict() works on V1 too
    features = req.model_dump() if hasattr(req, "model_dump") else req.dict()
    result = predict_risk(features)

    # FIX #16: return 503 if models are not trained yet
    if "error" in result:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


# FIX #14: serve feature importances via API so Streamlit doesn't need
#          local filesystem access (decouples frontend from backend host)
@app.get("/model/feature_importances")
def get_feature_importances():
    fi_path = os.path.join(BASE_DIR, "data", "models", "feature_importances.csv")
    if not os.path.exists(fi_path):
        raise HTTPException(
            status_code=503,
            detail="Feature importances not available. Train the model first.")
    df = pd.read_csv(fi_path)
    return df.to_dict(orient="records")
