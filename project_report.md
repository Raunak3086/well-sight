# Well-Sight (eRTMAC-NWIS) — Project Report

> **Nearby Wells Intelligence System** — SIH 2026 Problem Statement 26121 (Oil India Limited)

---

## 1. Executive Summary

Well-Sight is an **enterprise-grade, AI-powered drilling intelligence platform** that transforms historical well reports into actionable, real-time decision support for oil & gas drilling operations. It ingests unstructured PDFs/CSVs, extracts structured entities via LLMs, builds a Neo4j knowledge graph of wells/formations/events, and delivers predictive risk analytics, real-time telemetry monitoring, and grounded mitigation recommendations — all through a modern web interface.

> [!IMPORTANT]
> The system is explicitly designed as **decision support** — it never commands autonomous rig actions. All recommendations carry provenance labels and require human acknowledgement.

### Key Numbers

| Metric | Value |
|--------|-------|
| Backend API Endpoints | **68** REST + WebSocket + SSE |
| ML Models | **10+** (RF, XGBoost, LightGBM, Isolation Forest, PCA) |
| Test Cases | **374** across 28 test scripts |
| Source Documents Ingested | **32** (27 PDFs + 5 CSVs) |
| Structured Records | **203** validated JSON files |
| Frontend Pages/Routes | **12** (Next.js) + Streamlit 3-tab workbench |
| Python Dependencies | **30** packages |
| Lines in `api/main.py` | **3,808** |

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph Ingestion["📄 Document Ingestion"]
        PDF["PDF / CSV Uploads"] --> OCR["pdfplumber + PaddleOCR"]
        OCR --> RAW["Raw JSON"]
        RAW --> LLM["LLM Extraction<br/>(Ollama / OpenAI)"]
        LLM --> STRUCT["Structured JSON<br/>(Schema-Validated)"]
    end

    subgraph Storage["💾 Knowledge Storage"]
        STRUCT --> NEO4J["Neo4j Graph DB<br/>(Wells, Formations, Events,<br/>Casings, Equipment)"]
        STRUCT --> FAISS["FAISS Vector Index<br/>(384-d MiniLM-L6-v2)"]
        STRUCT --> BM25["BM25 Lexical Index"]
        NEO4J --> OFFSET["Offset Edge Calculation<br/>(Haversine Distance)"]
    end

    subgraph ML["🤖 ML & Risk Engine"]
        NEO4J --> FEAT["Feature Engineering<br/>(24 graph-derived features)"]
        FEAT --> RF["Random Forest + XGBoost<br/>Ensemble Risk Classifier"]
        TELEMETRY["Real-Time Telemetry"] --> ANOMALY["Isolation Forest<br/>Anomaly Detector"]
        TELEMETRY --> KICK["PCA + XGBoost<br/>Kick Detector"]
        TELEMETRY --> LOSS["5-Class XGBoost<br/>Loss Classifier"]
        TELEMETRY --> PRESSURE["Eaton + XGBoost<br/>Pressure Engine"]
        TELEMETRY --> STUCK["Engineering Index<br/>Stuck Pipe Risk"]
    end

    subgraph Retrieval["🔍 Hybrid RAG"]
        FAISS --> HYBRID["Hybrid Retriever<br/>(Dense + BM25 + Rerank)"]
        BM25 --> HYBRID
        NEO4J --> GRAPHRAG["GraphRAG Context<br/>Expansion"]
        HYBRID --> GRAPHRAG
    end

    subgraph API["⚡ FastAPI Backend"]
        GRAPHRAG --> CHAT["RAG Chat & Search"]
        RF --> RISK["Risk Prediction API"]
        ANOMALY --> REALTIME["Real-Time Streaming<br/>(WebSocket / SSE)"]
        HYBRID --> RECS["Recommendation Engine<br/>(DDR Evidence + SOP + ML)"]
    end

    subgraph Frontend["🖥️ User Interfaces"]
        API --> NEXTJS["Next.js 15 Web App"]
        API --> STREAMLIT["Streamlit Workbench"]
    end
```

---

## 3. Technology Stack

| Layer | Technologies |
|-------|-------------|
| **Backend API** | FastAPI, Uvicorn, Pydantic v2 |
| **Knowledge Graph** | Neo4j 5.18 Community (APOC) |
| **Vector Search** | FAISS (FlatL2, 384-d), SentenceTransformers (`all-MiniLM-L6-v2`) |
| **ML / Data Science** | scikit-learn, XGBoost, LightGBM, SHAP, NumPy, Pandas |
| **LLM Integration** | Ollama (Llama 3.1, local) / OpenAI (GPT-4o-mini, cloud) |
| **Document Ingestion** | pdfplumber, PaddleOCR, pdf2image |
| **Frontend (Production)** | Next.js 15, React 19, TypeScript 5.7, Tailwind CSS 3.4, Recharts, Leaflet |
| **Frontend (Demo)** | Streamlit |
| **Auth & Security** | JWT (HS256), bcrypt, 3-tier RBAC, sliding-window rate limiting |
| **Geospatial** | Folium, Leaflet, Haversine distance |
| **Reporting** | ReportLab (PDF generation) |
| **Containerization** | Docker (multi-stage), Docker Compose (3 services) |

---

## 4. Data Pipeline (6 Stages)

The ingestion pipeline is triggered via `POST /ingest` or the CLI `bootstrap.py`:

| Stage | Progress | Operation | Output |
|-------|----------|-----------|--------|
| 1 | 10% | **Parse Document** — pdfplumber / PaddleOCR / CSV parser | `*_raw.json` |
| 2 | 30% | **LLM Extraction** — Chunked parallel extraction with schema validation | `*_structured.json` |
| 3 | 50% | **Load to Graph** — Neo4j node/edge creation + offset edge calculation | Well/Formation/Event nodes |
| 4 | 70% | **Build Vector Index** — Embed lessons & events into FAISS | `faiss_index.bin` + metadata |
| 5 | 90% | **Train Risk Models** — Feature table from graph → RF + XGBoost ensemble | Model pickle files |
| 6 | 100% | **Complete** — Status persisted to SQLite `JobStore` | Pipeline status `done` |

---

## 5. Machine Learning Models

### 5.1 Supervised Risk & Downtime Forecasting

| Model | Algorithm | Features | Output |
|-------|-----------|----------|--------|
| **Risk Classifier** | Random Forest (200 trees) + XGBoost ensemble | 24 graph-derived offset features | 3-tier risk category (Low/Medium/High), probability, NPT hours |
| **Per-Hazard Classifiers** | XGBoost (100 trees each) | Same 24 features | `kick_probability`, `loss_probability`, `stuck_pipe_probability` |

### 5.2 Real-Time Hazard Detection

| Model | Algorithm | Input | Output |
|-------|-----------|-------|--------|
| **Kick Detector** | PCA (k=5) + XGBoost | 8 flow/mud channels | Kick probability, influx indicators |
| **Lost Circulation** | 5-class XGBoost (`multi:softprob`) | 16 drilling parameters | Severity distribution (None → Total) |
| **Anomaly Detector** | Isolation Forest + sigmoid calibration | 11 rolling telemetry features | Anomaly score \[0,1\], deviation flags |
| **Stuck Pipe Risk** | Weighted engineering index | Mechanics, differential, packoff | Composite risk \[0,1\], sub-indices, triggers |
| **Pressure Engine** | Eaton equations + dual XGBoost regressors | Depth, sonic, compaction | Pore pressure, fracture gradient, kick/trip/frac margins |
| **Lithology Classifier** | LightGBM → XGBoost → RF fallback | 7 wireline curves + 3 crossplot ratios | 12-class FORCE 2020 lithology prediction |

### 5.3 Explainability
- **SHAP TreeExplainer** provides local feature attributions for all tree-based models, with a heuristic perturbation fallback when SHAP is unavailable.

---

## 6. Search & Retrieval (Hybrid RAG)

The retrieval pipeline combines three strategies with GraphRAG context expansion:

1. **Dense Vector Search** — FAISS FlatL2 over 384-d MiniLM-L6-v2 embeddings with adaptive window expansion for filtered queries
2. **Lexical BM25 Scoring** — In-memory Okapi BM25 (k₁=1.5, b=0.75) over structured drilling summaries
3. **Score Fusion** — Hybrid score: $\text{Score} = \alpha \cdot \text{Dense} + (1 - \alpha) \cdot \text{BM25}_{\text{norm}}$
4. **Second-Stage Reranking** — Lexical-semantic coverage reranker: $0.72 \times \text{hybrid}_{\text{norm}} + 0.28 \times \text{coverage}$
5. **GraphRAG Expansion** — Neo4j multi-hop traversal attaching offset relations, formation lithology, and co-occurring hazards

---

## 7. Recommendation Engine

Generates transparent, auditable mitigation advisories from three tiers:

| Tier | Source | Examples |
|------|--------|---------|
| **Historical DDR Evidence** | Offset well incident records via hybrid retrieval | "Well W-042 experienced kick at 2,850m in Tipam — successfully controlled with 11.2 ppg kill mud" |
| **Engineering SOP** | API RP 59, API RP 13D, IADC rules | "RULE-KICK-001: Space out, hard shut-in, record SICP/SIDPP" |
| **ML Predictive Guidance** | Real-time model outputs | "Kick probability elevated to 0.72 — monitor delta flow" |

### Safety Guardrails
- **Prompt injection defense** — regex sanitizer stripping adversarial patterns from untrusted DDR text
- **Autonomous command prohibition** — rejects any recommendation containing rig control prefixes (`SET_PUMP_RATE:`, `CLOSE_BOP_NOW:`, etc.)
- **Safety escalation engine** — `CRITICAL_WELL_CONTROL` (kicks) and `OPERATIONAL_ESCALATION` (severe losses/stuck pipe) with mandatory stop-work and supervisor sign-off

### Ranking Formula (6-Pillar)
$$\text{Score} = 0.25 \cdot S_{\text{formation}} + 0.20 \cdot S_{\text{depth}} + 0.15 \cdot S_{\text{well}} + 0.15 \cdot S_{\text{hazard}} + 0.15 \cdot S_{\text{success}} + 0.10 \cdot S_{\text{confidence}}$$

---

## 8. Real-Time Telemetry & Operations

- **Synthetic Simulator** — Generates sensor data with formation profile, noise, and offset baselines
- **Historical Replay** — Volve dataset replayer with seek, pause, resume, and speed control (0.25x–10x)
- **WebSocket Streaming** — Full-duplex broadcast with per-client backpressure queues and 30s heartbeat pings
- **SSE Alternative** — Server-Sent Events for clients that don't support WebSocket
- **Alert Engine** — Rule-based + baseline proximity alerts (active alerts, history, acknowledgement with audit)
- **Ahead-of-Bit Corridor** — 100m depth window scanning for upcoming stratigraphic hazards from offset data

---

## 9. Security & Observability

| Feature | Implementation |
|---------|---------------|
| **Authentication** | JWT (HS256, 24h expiry) with bcrypt password hashing |
| **RBAC** | 3 roles: `admin`, `engineer`, `analyst` — enforced per-endpoint |
| **Rate Limiting** | Sliding-window per IP+route (login: 10/min, expensive: 30/min, ingest: 15/min) |
| **Audit Trail** | Tamper-evident SQLite logging with automatic PII/credential scrubbing |
| **Correlation IDs** | UUID per request for end-to-end tracing |
| **Security Headers** | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, optional HSTS |
| **Metrics** | In-memory tracking: request counts, status classes, p50/p99 latency, auth failures, WS clients |

---

## 10. Frontend Application

### Production: Next.js 15 (12 Routes)

| Route | Purpose |
|-------|---------|
| `/login` | JWT authentication with demo account shortcuts |
| `/dashboard` | Operations command center — KPIs, hazard charts, offset dossiers, ahead-of-bit corridor |
| `/nearby-wells` | Spatial discovery with interactive Leaflet map, offset browser, and 6-pillar similarity ranking |
| `/nearby-wells/[wellId]` | Individual well dossier — stratigraphy, logs, drilling params, events, lessons |
| `/correlation` | Multi-well comparative analysis — cross-section, drilling parameters, formation risk matrix |
| `/realtime` | Live drilling intelligence — telemetry gauges, ML hazard widgets, pressure window, recommendations |
| `/chat` | GraphRAG conversational assistant with evidence drawer and corridor scope constraints |
| `/knowledge` | Filterable historical incident database and lessons learned repository |
| `/reports` | Pre-drill assessment report studio with PDF generation |
| `/ingest` | Document upload pipeline with DDR preview validation and progress tracking |
| `/users` | Admin RBAC user management (create, edit roles, reset passwords, delete) |

### Component Library: 60+ purpose-built components
- **32 atomic UI components** (Button, Card, Modal, DataTable, Toast, etc.)
- **28+ domain components** (FormationColumn, GaugeCard, KickIndicatorWidget, DrillingWindowChart, SHAPFactorChart, etc.)

### Demo: Streamlit 3-Tab Workbench
- **Location Analysis** — Risk assessment with offset metrics and Folium map
- **Ask NWIS** — Location-scoped knowledge search (FAISS / LLM modes)
- **Ingest Docs** — Simple PDF/CSV upload interface

---

## 11. Deployment Architecture

```mermaid
flowchart LR
    subgraph Docker["Docker Compose (nwis-net)"]
        NEO4J["🗄️ Neo4j 5.18<br/>:7474 / :7687"]
        BACKEND["⚡ FastAPI Backend<br/>:8000<br/>(python:3.11-slim)"]
        FRONTEND["🖥️ Next.js 15<br/>:3000<br/>(node:20-alpine)"]
    end

    FRONTEND -->|"/api/* proxy"| BACKEND
    BACKEND -->|"Bolt"| NEO4J
    BACKEND -->|"REST"| OLLAMA["🦙 Ollama<br/>(Llama 3.1)"]

    USER["👤 User"] -->|"HTTPS"| FRONTEND
```

| Service | Image | Port | Healthcheck |
|---------|-------|------|-------------|
| **neo4j** | `neo4j:5.18-community` | 7474, 7687 | `wget --spider http://localhost:7474` |
| **backend** | Custom (`python:3.11-slim`) | 8000 | `curl -f http://localhost:8000/health` |
| **frontend** | Custom (`node:20-alpine`) | 3000 | `wget --spider http://localhost:3000/` |

---

## 12. Indian Basin Coverage

The system includes a synthetic well data generator calibrated to **4 Indian sedimentary basins**:

| Basin | Key Formations | Fields | Pore Pressure Range |
|-------|---------------|--------|-------------------|
| **Upper Assam** | Alluvium, Girujan Clay, Tipam Sandstone, Barail, Kopili Shale, Sylhet Limestone | Nahorkatiya, Moran, Lakwa, Geleki | 8.9–11.5 ppg |
| **Assam-Arakan** | Surma, Bhuban, Bokabil, Barail | Tripura, Baramura, Rokhia | 9.5–13.8 ppg |
| **Cambay** | Alluvium, Kalol, Kadi, Cambay Shale, Olpad | Ankleshwar, Kalol, Nawagam | 8.6–10.8 ppg |
| **KG Basin** | Deltaic Sediments, Razole, Raghavapuram Shale, Golapalli | Razole, Narsapur, Tatipaka | 9.0–15.5 ppg |

---

## 13. API Endpoint Summary (68 Endpoints)

| Category | Count | Key Endpoints |
|----------|-------|---------------|
| System Health & Probes | 3 | `/`, `/health`, `/ready` |
| Authentication | 2 | `/auth/login`, `/auth/me` |
| User Management | 6 | `/users` CRUD + password reset |
| Ingestion Pipeline | 4 | `/ingest`, `/pipeline_status/{id}`, `/ingestion/history`, `/ingest/validate` |
| Wells & Geospatial | 10 | `/wells/active/list`, `/wells/nearby`, `/wells/correlation`, `/wells/similarity`, `/wells/{id}/logs` |
| Pre-Drill Assessment | 1 | `/assess_location` |
| Knowledge & RAG | 5 | `/chat`, `/rag/search`, `/knowledge/browse`, `/knowledge/event_types`, `/knowledge/formations` |
| Recommendations | 2 | `/recommendations/generate`, `/recommendations` |
| ML & Risk Prediction | 9 | `/predict_risk`, `/predict_ensemble`, `/ml/detect_anomaly`, `/ml/predict_kick`, `/ml/predict_lost_circulation`, `/ml/stuck_pipe_risk`, `/ml/predict_pressure`, `/ml/predict_lithology` |
| Central Risk | 3 | `/risk/evaluate`, `/risk/evaluate_depth_corridor`, `/wells/{id}/pressure_profile` |
| Real-Time Telemetry | 12 | `/realtime/start`, `/realtime/stop`, `/realtime/replay/*`, `/ws/realtime`, `/sse/realtime`, `/realtime/snapshot` |
| Alerts | 4 | `/alerts/active`, `/alerts/history`, `/alerts/{id}/dismiss`, `/realtime/alerts/corridor` |
| Reports | 1 | `/reports/generate` |
| Audit & Observability | 2 | `/audit/logs`, `/metrics` |
| SIH Demo Workflow | 4 | `/demo/state`, `/demo/step`, `/demo/reset`, `/demo/action` |

---

## 14. Testing

**374 test cases** across 28 scripts covering:
- Core pipelines (ingestion, search, graph, schema validation)
- ML models (hazards, anomaly detection, lithology, risk engine, similarity)
- Security (auth, RBAC, user management, observability)
- Real-time (WebSocket streams, replay, corridor scanning)
- Decision support (recommendations, GraphRAG)
- Integration (full endpoint coverage, OpenAPI spec, demo workflow)
