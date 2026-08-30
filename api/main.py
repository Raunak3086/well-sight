from fastapi import FastAPI, File, UploadFile, BackgroundTasks
from pydantic import BaseModel
import os
import shutil
from typing import List, Optional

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
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.1")

client = OpenAI(
    base_url=OLLAMA_BASE_URL,
    api_key="ollama"
)

# Initialize search index
search_index = FAISSIndex()
search_index.load()

class RAGQuery(BaseModel):
    query: str

class RiskQuery(BaseModel):
    total_depth: float
    num_offset_wells: int
    num_offset_kicks: int
    num_offset_losses: int
    avg_offset_npt: float

def pipeline_task(file_path: str):
    """Background task to run full ingestion pipeline on a new document."""
    print(f"Starting pipeline for {file_path}")
    raw_res = process_document(file_path)
    if not raw_res: return
    
    raw_path = f"data/structured/{raw_res['doc_id']}_raw.json"
    struct_res = process_raw_json(raw_path)
    
    if struct_res:
        load_well_to_graph(struct_res)
        compute_offset_edges()
        build_index_from_structured()
        search_index.load()
        build_feature_table()
        train_risk_model()
    print(f"Finished pipeline for {file_path}")

@app.post("/ingest")
async def ingest_document(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    os.makedirs("data/raw_uploads", exist_ok=True)
    file_path = f"data/raw_uploads/{file.filename}"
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
    if not search_index.metadata:
        return {"answer": "Search index is empty. Please ingest some documents first."}
        
    results = search_index.search(req.query, k=3)
    
    context = ""
    sources = []
    for r in results:
        meta = r["metadata"]
        context += f"From well {meta['well_id']} ({meta['source_type']}):\n{meta['text']}\n\n"
        sources.append(meta['well_id'])
        
    system_prompt = "You are a drilling expert assistant. Answer the user's question based ONLY on the provided context."
    prompt = f"Context:\n{context}\n\nQuestion: {req.query}"
    
    try:
        response = client.chat.completions.create(
            model=OLLAMA_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ]
        )
        answer = response.choices[0].message.content
    except Exception as e:
        answer = f"Error querying LLM: {e}"
    
    return {
        "answer": answer,
        "sources": list(set(sources))
    }

@app.post("/predict_risk")
def predict_risk_endpoint(req: RiskQuery):
    features = req.model_dump()
    result = predict_risk(features)
    return result
