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
import time

# Ensure project root is on the path
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(BASE_DIR, ".env"))

from tqdm import tqdm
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
    pipeline_start = time.perf_counter()
    stage_times = {}

    print("=" * 60)
    print("  Well-Sight Bootstrap Pipeline")
    print("=" * 60)

    # ── Step 1 & 2: Ingest + LLM Extract ────────────────────────────
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    os.makedirs(STRUCTURED_DIR, exist_ok=True)

    upload_files = [
        f for f in os.listdir(UPLOADS_DIR)
        if not f.startswith(".")
    ]

    ingest_time = 0.0
    extract_time = 0.0

    if not upload_files:
        print(f"\n[Step 1] No files found in {UPLOADS_DIR}")
        print("  → Add PDF or CSV well reports to data/raw_uploads/ and re-run.")
    else:
        print(f"\n[Step 1-2] Ingesting & extracting {len(upload_files)} file(s) ...")
        for filename in tqdm(upload_files, desc="  Documents", unit="file",
                             bar_format="  {l_bar}{bar}| {n_fmt}/{total_fmt} [{elapsed}<{remaining}]"):
            file_path = os.path.join(UPLOADS_DIR, filename)
            print(f"\n  ── {filename} ──")
            try:
                # Step 1: Ingestion
                t0 = time.perf_counter()
                raw_res = process_document(file_path)
                t_ingest = time.perf_counter() - t0
                ingest_time += t_ingest

                if not raw_res:
                    print(f"  ✗ Ingestion returned None for {filename}")
                    continue

                raw_path = os.path.join(
                    STRUCTURED_DIR, f"{raw_res['doc_id']}_raw.json"
                )

                # Step 2: LLM structured extraction
                t0 = time.perf_counter()
                struct_res = process_raw_json(raw_path, output_dir=STRUCTURED_DIR)
                t_extract = time.perf_counter() - t0
                extract_time += t_extract

                if not struct_res:
                    print(f"  ✗ LLM extraction failed for {filename}")
                    continue
                print(f"  ✓ Well: {struct_res.get('well_id')}")

            except Exception as e:
                print(f"  ✗ ERROR processing {filename}: {e}")

    stage_times["1. Ingestion (Parse/OCR)"] = ingest_time
    stage_times["2. LLM Extraction"] = extract_time

    # ── Step 3: Load all structured files into Neo4j ────────────────
    print("\n[Step 3] Loading structured data into Neo4j knowledge graph ...")
    t0 = time.perf_counter()
    try:
        ensure_indexes()
        process_directory(directory=STRUCTURED_DIR)
        print("  ✓ Graph loaded.")
    except Exception as e:
        print(f"  ✗ Graph loading failed: {e}")
    stage_times["3. Graph Loading"] = time.perf_counter() - t0

    # ── Step 4: Compute offset edges ────────────────────────────────
    print("\n[Step 4] Computing offset edges between wells ...")
    t0 = time.perf_counter()
    try:
        compute_offset_edges()
        print("  ✓ Offset edges computed.")
    except Exception as e:
        print(f"  ✗ Offset edge computation failed: {e}")
    stage_times["4. Offset Edges"] = time.perf_counter() - t0

    # ── Step 5: Build FAISS search index ────────────────────────────
    print("\n[Step 5] Building FAISS semantic search index ...")
    t0 = time.perf_counter()
    try:
        build_index_from_structured(directory=STRUCTURED_DIR)
        print("  ✓ FAISS index built and saved.")
    except Exception as e:
        print(f"  ✗ FAISS index build failed: {e}")
    stage_times["5. FAISS Indexing"] = time.perf_counter() - t0

    # ── Step 6: Build ML feature table & train models ───────────────
    print("\n[Step 6] Building ML feature table and training risk models ...")
    t0 = time.perf_counter()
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
    stage_times["6. ML Training"] = time.perf_counter() - t0

    # ── Summary ─────────────────────────────────────────────────────
    total_time = time.perf_counter() - pipeline_start
    print("\n" + "=" * 60)
    print("  [Timer]  PIPELINE TIMING SUMMARY")
    print("=" * 60)
    for stage, elapsed in stage_times.items():
        pct = (elapsed / total_time * 100) if total_time > 0 else 0
        bar_len = int(pct / 2.5)
        bar = "█" * bar_len + "░" * (40 - bar_len)
        print(f"  {stage:<30s} {elapsed:>7.2f}s  {bar} {pct:>5.1f}%")
    print(f"  {'TOTAL':<30s} {total_time:>7.2f}s")
    print("=" * 60)
    print("  Bootstrap complete!")
    print("  You can now start the API:  uvicorn api.main:app --reload")
    print("  And the UI:                 streamlit run app/streamlit_app.py")
    print("=" * 60)

if __name__ == "__main__":
    run_bootstrap()
