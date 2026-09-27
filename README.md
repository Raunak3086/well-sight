# Well-Sight — eRTMAC-NWIS

> **AI-Powered Offset Well Knowledge and Decision Support Platform for Drilling Operations**  
> **SIH 2026** · Problem Statement 26121 · Oil India Limited

---

## Overview

Drilling operations in geologically complex Indian basins face critical challenges due to fragmented institutional knowledge. Historical insights — mud losses, kicks, stuck pipe incidents, formation-specific risks, and remedial actions — are buried across thousands of Well Completion Reports (WCRs), Daily Drilling Reports (DDRs), and legacy PDF documents. Engineers spend hours manually searching historical records, relying on individual memory rather than data-driven intelligence.

**Well-Sight (eRTMAC-NWIS)** bridges this operational gap by transforming unstructured drilling documentation into an interactive, AI-powered intelligence network. The platform:

- **Extracts** engineering entities from PDFs/CSVs using LLMs + OCR into a **Neo4j Knowledge Graph**
- **Indexes** technical narratives into a **FAISS + BM25 Hybrid RAG** system for sub-100ms evidence retrieval
- **Predicts** drilling hazards via **10+ specialized ML models** (kick, loss, anomaly, stuck pipe, pressure, lithology)
- **Streams** real-time telemetry with **ahead-of-bit corridor alerts** warning engineers *before* problems occur
- **Recommends** evidence-backed mitigations from historical DDR records, API/IADC engineering SOPs, and ML predictions

Architected for **dual-mode deployment**: runs 100% air-gapped on-premise using Ollama (Llama 3.1) or connects to enterprise cloud models (OpenAI GPT-4o).

---

## Architecture

```mermaid
flowchart TD
    subgraph INGESTION["1. Ingestion & Preprocessing"]
        A1["Drilling Reports (PDF, Scanned PDF, CSV)"] --> B1{"Router & Parser"}
        B1 -->|"Digital PDF"| C1["pdfplumber Extractor"]
        B1 -->|"Scanned PDF"| C2["pdf2image + PaddleOCR"]
        B1 -->|"Tabular CSV"| C3["Pandas Ingestion Engine"]
    end

    subgraph EXTRACTION["2. LLM Extraction & Validation"]
        C1 --> D1["Raw JSON Payload"]
        C2 --> D1
        C3 --> D1
        D1 --> E1["LLM Schema Extraction<br/>(Ollama / OpenAI)"]
        E1 --> F1["JSON Schema Validation"]
    end

    subgraph STORAGE["3. Multi-Model Storage"]
        F1 --> G1[("Neo4j Knowledge Graph<br/>(Wells, Events, Formations,<br/>Casings, Equipment)")]
        F1 --> G2[("FAISS Vector Index<br/>(384-d MiniLM-L6-v2)")]
        F1 --> G3[("BM25 Lexical Index")]
        G1 --> G4["Offset Edge Calculator<br/>(Haversine Distance)"]
    end

    subgraph ML_ENGINE["4. ML Prediction Engine"]
        G1 --> H1["Feature Engineering<br/>(24 Graph-Derived Features)"]
        H1 --> H2["Risk Ensemble<br/>(RF + XGBoost)"]
        T1["Real-Time Telemetry"] --> H3["Kick Detector (PCA + XGB)"]
        T1 --> H4["Loss Classifier (5-Class XGB)"]
        T1 --> H5["Anomaly Detector (IsolationForest)"]
        T1 --> H6["Pressure Engine (Eaton + XGB)"]
        T1 --> H7["Stuck Pipe Index (4-Pillar)"]
        T1 --> H8["Lithology Classifier (LGBM/XGB)"]
    end

    subgraph RETRIEVAL["5. Hybrid RAG"]
        G2 --> I1["Score Fusion<br/>(α·Dense + (1-α)·BM25)"]
        G3 --> I1
        I1 --> I2["Second-Stage Reranker"]
        I2 --> I3["GraphRAG Context Expansion"]
        G1 --> I3
    end

    subgraph OUTPUT["6. Decision Support"]
        I3 --> J1["3-Tier Recommendations<br/>(DDR Evidence + SOP + ML)"]
        H2 --> J2["Operations Dashboard"]
        H3 --> J3["Ahead-of-Bit Corridor Alerts"]
        H5 --> J4["Real-Time Telemetry Stream<br/>(WebSocket / SSE)"]
        J1 --> J5["PDF Assessment Report"]
        J2 --> K1["Next.js 15 Web App"]
        J3 --> K1
        J4 --> K1
        J5 --> K1
        J2 --> K2["Streamlit Workbench"]
    end
```

---

## Key Features

### Document Intelligence
- **Multi-Format Ingestion** — Digital PDFs (pdfplumber), scanned documents (PaddleOCR), and CSV datasets
- **LLM Schema Extraction** — Parallel chunked extraction with JSON schema validation and retry feedback loops
- **DDR Validation Engine** — Per-event confidence scoring with domain validation warnings

### Knowledge Graph & Search
- **Neo4j Knowledge Graph** — Wells, Formations, Events, Casings, Equipment with Haversine-based `:OFFSET_OF` spatial edges
- **Hybrid RAG Retrieval** — FAISS dense vectors + BM25 lexical scoring + Neo4j GraphRAG multi-hop expansion
- **Sub-100ms Evidence Retrieval** — Knowledge search runs entirely without LLM at query time; LLM explanation is optional

### Predictive ML Engine (10+ Models)
| Model | Algorithm | Prediction |
|-------|-----------|------------|
| **Risk Classifier** | Random Forest (200 trees) + XGBoost ensemble | 3-tier risk category + NPT hours |
| **Kick Detector** | PCA (k=5) + XGBoost | Kick probability + influx indicators |
| **Lost Circulation** | 5-class XGBoost (`multi:softprob`) | Severity: None → Seepage → Partial → Severe → Total |
| **Anomaly Detector** | Isolation Forest + sigmoid calibration | Anomaly score [0,1] + deviation flags |
| **Stuck Pipe Risk** | 4-pillar engineering index | Mechanical + Differential + Pack-off + Offset Proximity |
| **Pressure Engine** | Eaton equations + dual XGBoost regressors | Pore pressure, fracture gradient, kick/trip/frac margins |
| **Lithology Classifier** | LightGBM → XGBoost → RF fallback | 12-class FORCE 2020 lithology prediction |
| **SHAP Explainability** | TreeExplainer | Per-feature attribution for all tree-based models |

### Real-Time Operations
- **Synthetic Simulator** — Formation-aware telemetry generation with sensor noise profiles
- **Historical Replay** — Volve dataset replayer with seek, pause, resume, and speed control (0.25x–10x)
- **WebSocket + SSE Streaming** — Full-duplex broadcast with per-client backpressure and 30s heartbeat pings
- **Alert Engine** — Rule-based + baseline proximity alerts with audit-logged acknowledgement
- **Ahead-of-Bit Corridor** — 100m depth window scanning for upcoming stratigraphic hazards from offset data

### Recommendation Engine
- **3-Tier Grounded Advisories** — `[HISTORICAL DDR EVIDENCE]` → `[ENGINEERING SOP]` → `[ML PREDICTIVE GUIDANCE]`
- **6-Pillar Ranking** — Formation similarity, depth proximity, well similarity, hazard matching, historical success, evidence confidence
- **Safety Guardrails** — Prompt injection defense, autonomous command prohibition, mandatory well-control escalation
- **Human-in-the-Loop** — Strictly decision support; AI advises, engineer decides

### Security & Observability
- **JWT Authentication** (HS256, 24h expiry) with bcrypt password hashing
- **3-Tier RBAC** — `admin`, `engineer`, `analyst` enforced per-endpoint
- **Sliding-Window Rate Limiting** — Per IP+route (login: 10/min, expensive: 30/min, ingest: 15/min)
- **Tamper-Evident Audit Trail** — SQLite logging with automatic PII/credential scrubbing
- **Correlation ID Tracing** — UUID per request with p50/p99 latency metrics

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Production Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS | 12-route enterprise web application |
| **Demo UI** | Streamlit | 3-tab operator workbench for rapid demos |
| **API Backend** | FastAPI, Uvicorn, Pydantic v2 | 68 REST + WebSocket + SSE endpoints |
| **Knowledge Graph** | Neo4j 5.18 Community (APOC) | Graph DB for wells, formations, events, spatial edges |
| **Vector Search** | FAISS (FlatL2, 384-d), SentenceTransformers | Dense semantic retrieval (`all-MiniLM-L6-v2`) |
| **Lexical Search** | BM25 (Okapi) | Keyword-based retrieval and hybrid score fusion |
| **ML / Data Science** | scikit-learn, XGBoost, LightGBM, SHAP | 10+ hazard prediction models with explainability |
| **LLM Integration** | Ollama (Llama 3.1) / OpenAI (GPT-4o-mini) | Document extraction (ingestion-time only) |
| **Document Ingestion** | pdfplumber, PaddleOCR, pdf2image | Multi-format PDF/CSV parsing with OCR |
| **Geospatial** | Folium, Leaflet.js, Haversine | Interactive maps and spatial proximity calculations |
| **Auth & Security** | PyJWT, bcrypt | JWT tokens, RBAC, rate limiting, audit logging |
| **Reporting** | ReportLab | Automated PDF risk assessment report generation |
| **Containerization** | Docker, Docker Compose | 3-service production deployment (Neo4j + FastAPI + Next.js) |

---

## Project Structure

```
well-sight/
├── api/                # FastAPI backend (68 endpoints, middleware, job store, rate limiter, metrics)
├── app/                # Streamlit interactive workbench (3-tab layout)
├── auth/               # JWT authentication, RBAC, user store, tamper-evident audit trail
├── bootstrap.py        # One-shot 6-stage initialization pipeline runner
├── data/               # Storage (raw uploads, structured JSONs, models, FAISS index, SQLite DBs)
├── demo/               # SIH presentation 10-step deterministic state machine
├── docker-compose.yml  # 3-container production deployment (Neo4j + Backend + Frontend)
├── Dockerfile          # Multi-stage production backend container
├── extraction/         # LLM-based extraction, JSON schema, DDR validator
├── frontend/           # Next.js 15 production web app (12 routes, 60+ components)
├── geo/                # Geospatial analysis, Haversine calculations, Folium map generation
├── graph/              # Neo4j graph loader, schema constraints, offset edges, GraphRAG
├── ingestion/          # Document ingestion router (digital PDF, OCR, CSV)
├── ml/                 # ML models (kick, loss, anomaly, pressure, stuck pipe, lithology, ensemble)
│   ├── anomaly/        #   Isolation Forest anomaly detector
│   ├── explainability/ #   SHAP TreeExplainer
│   ├── kick/           #   PCA + XGBoost kick detector
│   ├── lithology/      #   FORCE 2020 lithology classifier
│   ├── lost_circulation/ # 5-class loss severity classifier
│   ├── pressure/       #   Eaton + XGBoost pressure engine
│   └── stuck_pipe/     #   4-pillar stuck pipe risk index
├── realtime/           # Telemetry simulator, Volve replayer, WebSocket broadcaster, alert engine
├── recommendation/     # 3-tier recommendation engine (DDR evidence + SOP rules + ML guidance)
├── reports/            # PDF risk assessment report generator (ReportLab)
├── risk/               # Central multi-hazard risk evaluation engine
├── search/             # FAISS index, BM25, embeddings, hybrid retriever, reranker
├── similarity/         # 6-pillar multi-dimensional well similarity ranking
├── tests/              # 374 test cases across 28 test scripts
└── utils/              # LLM client, oilfield unit conversions, configuration helpers
```

---

## Data Pipeline (6 Stages)

```
[Raw Files] ──> [1. Parse] ──> [2. LLM Extract] ──> [3. Graph Load] ──> [4. FAISS Index]
                                                                               │
[Pipeline Complete] <── [6. Train ML] <── [5. Feature Engineering] <───────────┘
```

| Stage | Progress | Operation |
|-------|----------|-----------|
| 1 | 10% | **Parse Document** — pdfplumber / PaddleOCR / CSV parser → `*_raw.json` |
| 2 | 30% | **LLM Extraction** — Parallel chunked extraction with schema validation → `*_structured.json` |
| 3 | 50% | **Load to Graph** — Neo4j node/edge creation + Haversine offset edge calculation |
| 4 | 70% | **Build Vector Index** — Embed lessons & events into FAISS + BM25 indices |
| 5 | 90% | **Feature Engineering + Train ML** — 24 graph features → RF + XGBoost ensemble training |
| 6 | 100% | **Complete** — Status persisted to SQLite `JobStore` |

---

## Indian Basin Coverage

| Basin | Key Formations | Fields | Pore Pressure |
|-------|---------------|--------|---------------|
| **Upper Assam** | Alluvium, Girujan Clay, Tipam Sandstone, Barail, Kopili Shale, Sylhet Limestone | Nahorkatiya, Moran, Lakwa, Geleki | 8.9–11.5 ppg |
| **Assam-Arakan** | Surma, Bhuban, Bokabil, Barail | Tripura, Baramura, Rokhia | 9.5–13.8 ppg |
| **Cambay** | Alluvium, Kalol, Kadi, Cambay Shale, Olpad | Ankleshwar, Kalol, Nawagam | 8.6–10.8 ppg |
| **KG Basin** | Deltaic Sediments, Razole, Raghavapuram Shale, Golapalli | Razole, Narsapur, Tatipaka | 9.0–15.5 ppg |

---

## Setup Instructions

### Prerequisites
- **Python** 3.10+
- **Node.js** v18+ (for Next.js frontend)
- **Neo4j** Desktop or Docker (`bolt://localhost:7687`)
- **Ollama** with `llama3.1` (`ollama pull llama3.1`) **OR** OpenAI API key

### Quick Start

```bash
# 1. Clone
git clone https://github.com/Raunak3086/well-sight.git
cd well-sight

# 2. Virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1        # Windows
# source venv/bin/activate          # Linux/macOS

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment
cp .env.example .env               # Edit with your Neo4j/LLM credentials

# 5. Start Neo4j
# Ensure Neo4j is running at bolt://localhost:7687

# 6. Run bootstrap pipeline (ingest → extract → graph → index → train)
python bootstrap.py

# 7. Start FastAPI backend
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload

# 8. Start Next.js frontend (separate terminal)
cd frontend && npm install && npm run dev

# 9. (Optional) Streamlit demo UI
streamlit run app/streamlit_app.py
```

### Docker Deployment

```bash
docker-compose up --build
```

| Service | Port | Healthcheck |
|---------|------|-------------|
| **Neo4j** | 7474, 7687 | `wget --spider http://localhost:7474` |
| **Backend** | 8000 | `curl -f http://localhost:8000/health` |
| **Frontend** | 3000 | `wget --spider http://localhost:3000/` |

---

## API Endpoints (68 Total)

| Category | Count | Key Endpoints |
|----------|-------|---------------|
| System Health | 3 | `/`, `/health`, `/ready` |
| Authentication | 2 | `/auth/login`, `/auth/me` |
| User Management | 6 | `/users` CRUD + password reset |
| Ingestion Pipeline | 4 | `/ingest`, `/pipeline_status/{id}`, `/ingestion/history`, `/ingest/validate` |
| Wells & Geospatial | 10 | `/wells/active/list`, `/wells/nearby`, `/wells/correlation`, `/wells/similarity`, `/wells/{id}/logs` |
| Pre-Drill Assessment | 1 | `/assess_location` |
| Knowledge & RAG | 5 | `/chat`, `/rag/search`, `/knowledge/browse`, `/knowledge/event_types`, `/knowledge/formations` |
| Recommendations | 2 | `/recommendations/generate`, `/recommendations` |
| ML Prediction | 9 | `/predict_risk`, `/predict_ensemble`, `/ml/detect_anomaly`, `/ml/predict_kick`, `/ml/predict_lost_circulation`, `/ml/stuck_pipe_risk`, `/ml/predict_pressure`, `/ml/predict_lithology` |
| Central Risk | 3 | `/risk/evaluate`, `/risk/evaluate_depth_corridor`, `/wells/{id}/pressure_profile` |
| Real-Time Telemetry | 12 | `/realtime/start`, `/realtime/stop`, `/realtime/replay/*`, `/ws/realtime`, `/sse/realtime` |
| Alerts | 4 | `/alerts/active`, `/alerts/history`, `/alerts/{id}/dismiss`, `/realtime/alerts/corridor` |
| Reports | 1 | `/reports/generate` |
| Audit & Metrics | 2 | `/audit/logs`, `/metrics` |
| Demo Workflow | 4 | `/demo/state`, `/demo/step`, `/demo/reset`, `/demo/action` |

Full interactive API documentation: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `ollama` | LLM backend: `ollama` (local) or `openai` (cloud) |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | Ollama API endpoint |
| `OLLAMA_MODEL` | `llama3.1` | Ollama model tag |
| `OPENAI_API_KEY` | — | Required when `LLM_PROVIDER=openai` |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model for extraction |
| `NEO4J_URI` | `bolt://localhost:7687` | Neo4j Bolt connection URI |
| `NEO4J_USER` | `neo4j` | Neo4j username |
| `NEO4J_PASSWORD` | `password123` | Neo4j password |
| `JWT_SECRET_KEY` | — | 32+ char secret for JWT signing |
| `RATE_LIMIT_ENABLED` | `true` | Enable/disable rate limiting |
| `MAX_UPLOAD_MB` | `100` | Max document upload size (MB) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,...` | Allowed frontend origins |

See `.env.example` for the complete configuration reference.

---

## Testing

```bash
pytest tests/ -v
```

**374 test cases** across 28 scripts covering:
- Core pipelines (ingestion, search, graph, schema validation)
- ML models (hazards, anomaly detection, lithology, risk engine, similarity)
- Security (auth, RBAC, user management, observability)
- Real-time (WebSocket streams, replay, corridor scanning)
- Decision support (recommendations, GraphRAG)
- Integration (full endpoint coverage, OpenAPI spec, demo workflow)

---

## Default Demo Accounts

| Username | Password | Role |
|----------|----------|------|
| `admin` | `admin123` | Admin |
| `engineer` | `drill2024` | Engineer |
| `analyst` | `data2024` | Analyst |

---

## License & Credits

- **Team:** Top Gun (Team ID: 88223)
- **Initiative:** Smart India Hackathon 2026 · Oil India Limited
- **License:** Internal Enterprise / Academic Evaluation License
