"""
bootstrap.py — One-shot pipeline runner for Well-Sight (eRTMAC-NWIS)

Run this script from the project root after setting up .env to:
  1. Process all documents already in data/raw_uploads/
  2. Extract structured data via LLM
  3. Load into Neo4j knowledge graph
  4. Compute offset edges between wells
  5. Build FAISS vector search index
  6. Build ML feature table and train risk models

Usage:
    python bootstrap.py

Prerequisites:
    - .env configured (LLM_PROVIDER, Neo4j credentials)
    - pip install -r requirements.txt
    - Ollama running with llama3.1  OR  OPENAI_API_KEY set
    - Neo4j instance reachable
"""

import os
import sys

# Ensure project root is on the path
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(BASE_DIR, ".env"))

from ingestion.router import process_document
from extraction.llm_extract import process_raw_json
from graph.loader import load_well_to_graph, process_directory, ensure_indexes
from graph.offset_edges import compute_offset_edges
from search.faiss_index import build_index_from_structured
from ml.build_features import build_feature_table
from ml.train_rf import train_risk_model

UPLOADS_DIR   = os.path.join(BASE_DIR, "data", "raw_uploads")
STRUCTURED_DIR = os.path.join(BASE_DIR, "data", "structured")

def run_bootstrap():
    print("=" * 60)
    print("  Well-Sight Bootstrap Pipeline")
    print("=" * 60)

    # ── Step 1: Ingest all raw uploads ──────────────────────────────
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    os.makedirs(STRUCTURED_DIR, exist_ok=True)

    upload_files = [
        f for f in os.listdir(UPLOADS_DIR)
        if not f.startswith(".")
    ]

    if not upload_files:
        print(f"\n[Step 1] No files found in {UPLOADS_DIR}")
        print("  → Add PDF or CSV well reports to data/raw_uploads/ and re-run.")
    else:
        print(f"\n[Step 1] Ingesting {len(upload_files)} file(s) from data/raw_uploads/ ...")
        for filename in upload_files:
            file_path = os.path.join(UPLOADS_DIR, filename)
            print(f"  Processing: {filename}")
            try:
                raw_res = process_document(file_path)
                if not raw_res:
                    print(f"  ✗ Ingestion returned None for {filename}")
                    continue

                raw_path = os.path.join(
                    STRUCTURED_DIR, f"{raw_res['doc_id']}_raw.json"
                )

                # ── Step 2: LLM structured extraction ───────────────────
                print(f"  Extracting structured data via LLM ...")
                struct_res = process_raw_json(raw_path, output_dir=STRUCTURED_DIR)
                if not struct_res:
                    print(f"  ✗ LLM extraction failed for {filename}")
                    continue
                print(f"  ✓ Structured data saved for well: {struct_res.get('well_id')}")

            except Exception as e:
                print(f"  ✗ ERROR processing {filename}: {e}")

    # ── Step 3: Load all structured files into Neo4j ────────────────
    print("\n[Step 3] Loading structured data into Neo4j knowledge graph ...")
    try:
        ensure_indexes()
        process_directory(directory=STRUCTURED_DIR)
        print("  ✓ Graph loaded.")
    except Exception as e:
        print(f"  ✗ Graph loading failed: {e}")

    # ── Step 4: Compute offset edges ────────────────────────────────
    print("\n[Step 4] Computing offset edges between wells ...")
    try:
        compute_offset_edges()
        print("  ✓ Offset edges computed.")
    except Exception as e:
        print(f"  ✗ Offset edge computation failed: {e}")

    # ── Step 5: Build FAISS search index ────────────────────────────
    print("\n[Step 5] Building FAISS semantic search index ...")
    try:
        build_index_from_structured(directory=STRUCTURED_DIR)
        print("  ✓ FAISS index built and saved.")
    except Exception as e:
        print(f"  ✗ FAISS index build failed: {e}")

    # ── Step 6: Build ML feature table & train models ───────────────
    print("\n[Step 6] Building ML feature table and training risk models ...")
    try:
        build_feature_table(output_path=os.path.join(BASE_DIR, "data", "ml_features.csv"))
        train_risk_model(
            features_path=os.path.join(BASE_DIR, "data", "ml_features.csv"),
            model_dir=os.path.join(BASE_DIR, "data", "models")
        )
        try:
            from ml.ensemble import train_ensemble
            train_ensemble(
                features_path=os.path.join(BASE_DIR, "data", "ml_features.csv"),
                model_dir=os.path.join(BASE_DIR, "data", "models")
            )
            print("  ✓ Ensemble models trained and saved.")
        except Exception as e:
            print(f"  ⚠ Ensemble training failed (non-fatal): {e}")
        print("  ✓ Models trained and saved.")
    except Exception as e:
        print(f"  ✗ ML training failed: {e}")

    print("\n" + "=" * 60)
    print("  Bootstrap complete!")
    print("  You can now start the API:  uvicorn api.main:app --reload")
    print("  And the UI:                 streamlit run app/streamlit_app.py")
    print("=" * 60)

if __name__ == "__main__":
    run_bootstrap()
