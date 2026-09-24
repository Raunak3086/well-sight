# eRTMAC-NWIS — Nearby Wells Intelligence System

> **AI-Powered Offset Well Knowledge and Decision Support Platform for Drilling Operations**  
> **Problem Statement ID:** 26121 | **Organization:** Oil India Limited

---

## Overview

In upstream oil and gas operations, drilling engineers routinely need to access and analyze historical well data, end-of-well reports (EOWR), daily drilling logs (DDR), and incident summaries scattered across thousands of legacy PDF files and tabular records. Manually reviewing these disparate, unstructured archives prior to spudding a new well is time-consuming, error-prone, and often leads to unmitigated drilling hazards such as stuck pipe, mud losses, formation kicks, and non-productive time (NPT).

**eRTMAC-NWIS (Nearby Wells Intelligence System)** bridges this critical operational gap by transforming unstructured and semi-structured well documentation into an interactive, structured intelligence network. The platform extracts engineering entities into a **Neo4j Knowledge Graph**, indexes technical narratives into a high-performance **FAISS Vector Store** for Retrieval-Augmented Generation (RAG), visualizes offset wells and formation boundaries on interactive **Geospatial Maps**, and evaluates pre-drill drilling hazards via an **Ensemble Machine Learning Risk Model**.

To meet strict data sovereignty and field deployment requirements in remote operating environments, NWIS is architected for **dual-mode deployment**: it can operate **100% on-premise and air-gapped** using local LLMs (via Ollama) and offline embeddings, or connect seamlessly to **enterprise cloud models** (via OpenAI).

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph INGESTION["1. Ingestion & Preprocessing"]
        A1["Drilling Reports (PDF, Scanned PDF, CSV)"] --> B1{"Router & Parser"}
        B1 -->|"Digital PDF"| C1["pdfplumber Extractor"]
        B1 -->|"Scanned PDF"| C2["pdf2image + PaddleOCR"]
        B1 -->|"Tabular CSV"| C3["Pandas Ingestion Engine"]
    end

    subgraph EXTRACTION["2. Semantic Extraction & Validation"]
        C1 --> D1["Raw JSON Payload"]
        C2 --> D1
        C3 --> D1
        D1 --> E1["LLM Schema Extraction (Ollama / OpenAI)"]
        E1 --> F1["Pydantic & JSON Schema Validation"]
    end

    subgraph STORAGE["3. Multi-Model Storage & Indexing"]
        F1 --> G1[("Neo4j Knowledge Graph\n(Wells, Events, Formations, Equipment)")]
        F1 --> G2[("FAISS Vector Index\n(all-MiniLM-L6-v2 Embeddings)")]
        F1 --> G3[("ML Feature Store\n(20+ Engineered Features)")]
    end

    subgraph ML_PIPELINE["4. Predictive Risk Modeling"]
        G3 --> H1["Model Training Pipeline"]
        H1 --> H2["Random Forest Classifier"]
        H1 --> H3["XGBoost Classifier"]
        H2 --> H4["Risk Ensemble Engine\n(3-Tier Classification)"]
        H3 --> H4
    end

    subgraph CORE_API["5. Application Backend (FastAPI)"]
        G1 --> I1["FastAPI Backend Services"]
        G2 --> I1
        H4 --> I1
        I1 --> J1["RAG Chat & Q&A Service"]
        I1 --> J2["Geospatial & Offset Well Correlator"]
        I1 --> J3["Real-Time Drilling Simulator & Alert Engine"]
        I1 --> J4["Automated PDF Report Generator"]
        I1 --> J5["JWT Authentication & RBAC"]
    end

    subgraph PRESENTATION["6. Client Frontends"]
        J1 --> K1["Streamlit Dashboard (Interactive Demo & Analysis)"]
        J2 --> K1
        J3 --> K1
        J4 --> K1
        J1 --> K2["Next.js 15 Production UI (React 19 + Tailwind CSS)"]
        J2 --> K2
        J3 --> K2
        J4 --> K2
    end
```

---

## Key Features

- **Multi-Format Document Ingestion:** Automatically ingests digital PDFs, scanned documents (OCR-processed with PaddleOCR and pdf2image), and structured CSV files.
- **Schema-Validated LLM Extraction:** Parses unstructured drilling narratives into normalized, schema-validated JSON containing well headers, lithology tops, casing schemes, equipment records, and incident histories.
- **Neo4j Knowledge Graph:** Models relationships across `Well`, `Formation`, `DrillingEvent`, `Equipment`, and `Casing` entities, with dynamic geospatial offset distance edges calculated between wells.
- **Location-Scoped FAISS Semantic RAG:** Context-aware Q&A search over lessons learned, drilling problems, and operational summaries filtered by spatial proximity and target formations.
- **Geospatial Offset Well Mapping:** Interactive Folium and Leaflet.js maps displaying nearby offset wells, event markers (kicks, losses, stuck pipe), and formation depth correlations.
- **ML Pre-Drill Risk Prediction:** Machine learning ensemble (Random Forest + XGBoost) trained on 20+ historical features to predict drilling risk probabilities.
- **3-Tier Risk Classification:** Clear categorizations (`Low`, `Medium`, `High`) paired with transparent risk-factor breakdowns and mitigation recommendations.
- **Real-Time Drilling Simulator & Alerts:** WebSocket and SSE-powered drilling telemetry simulator with an integrated threshold alert engine for dynamic kick/loss detection.
- **Automated PDF Assessment Reports:** Generates comprehensive, downloadable engineering risk assessment reports using ReportLab.
- **Enterprise Security & Role-Based Access:** JWT-based authentication with distinct role permissions (`admin`, `engineer`, `viewer`).
- **Dual Frontend Interfaces:** Includes both a rapid-prototyping **Streamlit** dashboard and a modern, production-ready **Next.js 15** web application.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Production Frontend** | Next.js 15, React 19, Tailwind CSS | High-performance, responsive web application for drilling engineers |
| **Rapid UI / Demo** | Streamlit | Fast exploration and operational demo interface |
| **API Backend** | FastAPI, Uvicorn | High-throughput async REST & WebSocket API backend |
| **LLM Inference** | OpenAI (GPT-4o-mini) / Ollama (Llama 3.1) | Hybrid cloud / fully on-premise structured entity extraction and RAG |
| **OCR Engine** | PaddleOCR, pdf2image | OCR text and table extraction from scanned drilling logs |
| **PDF Extraction** | pdfplumber | Digital PDF parsing and layout extraction |
| **Knowledge Graph** | Neo4j, Cypher | Graph database modeling wells, formations, events, and spatial edges |
| **Vector Search** | FAISS, Sentence Transformers (`all-MiniLM-L6-v2`) | High-speed dense vector search for semantic retrieval |
| **Machine Learning** | scikit-learn (Random Forest), XGBoost | Pre-drill hazard prediction, ensemble scoring, and feature attribution |
| **Geospatial Engine** | Folium, Leaflet.js | Interactive mapping of proposed and offset well trajectories |
| **Security & Auth** | PyJWT | Stateless JSON Web Token authentication with role-based permissions |
| **Report Generation** | ReportLab | Programmatic generation of engineering PDF risk assessment dossiers |
| **Data Validation** | Pydantic v2, JSON Schema | Strict schema validation and serialization for API and LLM outputs |

---

## Project Structure

```
well-sight/
├── api/              # FastAPI backend (endpoints, background pipeline, job store)
├── app/              # Streamlit interactive user interface & dashboard
├── auth/             # JWT authentication, role-based access control, and user store
├── bootstrap.py      # One-shot end-to-end initialization & ingestion pipeline runner
├── data/             # Data storage (raw uploads, structured JSONs, models, vector index)
├── extraction/       # LLM-based structured data extraction & schema definitions
├── frontend/         # Next.js 15 React production frontend application
├── geo/              # Geospatial analysis, offset distance calculations & Folium maps
├── graph/            # Neo4j knowledge graph loader, schema indexers & offset edges
├── ingestion/        # Document ingestion router (digital PDF, OCR, CSV)
├── ml/               # Feature engineering, Random Forest, XGBoost & ensemble models
├── realtime/         # Real-time drilling telemetry simulator & proactive alert engine
├── reports/          # Programmatic PDF risk assessment report generator (ReportLab)
├── search/           # FAISS semantic search indexer, embedder & RAG retriever
├── tests/            # Automated test suite (unit and integration tests)
└── utils/            # Shared LLM client utility & configuration helpers
```

---

## 7-Step Data Flow Pipeline

The end-to-end data ingestion and modeling pipeline (`bootstrap.py`) processes raw documents through seven automated stages:

```
[Raw Files] ──> [1. Ingest] ──> [2. LLM Extract] ──> [3. Graph Load] ──> [4. Offset Edges]
                                                                                  │
[Trained Models] <── [7. Train ML] <── [6. Features] <── [5. FAISS Index] <───────┘
```

1. **Smart Ingestion (OCR / PDF / CSV):** Inspects incoming files in `data/raw_uploads/`. Digital PDFs are parsed via `pdfplumber`, scanned documents are routed through `pdf2image` + `PaddleOCR`, and tabular datasets are ingested via Pandas.
2. **LLM Schema-Validated Extraction:** Extracted text is fed to the configured LLM (Ollama Llama 3.1 or OpenAI) with a strict JSON schema to generate normalized well records.
3. **Neo4j Knowledge Graph Loading:** Structured well entities, casing strings, formation intervals, equipment entries, and drilling events (kicks, losses, stuck pipe) are ingested into Neo4j.
4. **Offset Edge Computation:** Calculates Haversine distances between all pairs of wells in the graph, linking wells within proximity thresholds via `:OFFSET_TO` edges.
5. **FAISS Vector Index Building:** Chunks technical event narratives, formation summaries, and operational logs, computes dense embeddings (`all-MiniLM-L6-v2`), and builds the vector search index.
6. **ML Feature Engineering:** Aggregates graph topology, historical incident metrics, formation depths, and offset statistics into a consolidated training feature table (`ml_features.csv`).
7. **Ensemble Model Training:** Trains Random Forest and XGBoost classifiers against historical well outcomes and serializes the models to `data/models/`.

---

## Setup Instructions

### 1. Prerequisites
- **Python:** 3.10 or higher
- **Node.js:** v18+ (required only if running the Next.js frontend)
- **Neo4j Database:** Neo4j Desktop or Docker container running on `bolt://localhost:7687`
- **LLM Engine:** [Ollama](https://ollama.ai/) with `llama3.1` pulled (`ollama pull llama3.1`) **OR** a valid OpenAI API key.

### 2. Clone the Repository
```bash
git clone https://github.com/ashrith1932/well-sight.git
cd well-sight
```

### 3. Create and Activate a Virtual Environment
```bash
# Windows (PowerShell)
python -m venv venv
.\venv\Scripts\Activate.ps1

# Linux / macOS
python3 -m venv venv
source venv/bin/activate
```

### 4. Install Python Dependencies
```bash
pip install -r requirements.txt
```

### 5. Configure Environment Variables
Copy the template configuration and update your environment settings:
```bash
cp .env.example .env
```
Edit `.env` to specify your LLM provider (`ollama` or `openai`), Neo4j credentials, and model paths.

### 6. Start Neo4j
Ensure your Neo4j service is running and accessible at `bolt://localhost:7687`. Default credentials configured in `.env.example` are `neo4j` / `password`.

### 7. Run the Bootstrap Pipeline
Populate `data/raw_uploads/` with your initial well reports (PDF/CSV) and execute the pipeline:
```bash
python bootstrap.py
```

### 8. Start the FastAPI Backend
```bash
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
```
Interactive API documentation will be available at [http://localhost:8000/docs](http://localhost:8000/docs).

### 9. Start the Streamlit Application
In a separate terminal (with the virtual environment activated):
```bash
streamlit run app/streamlit_app.py
```
Access the Streamlit UI at [http://localhost:8501](http://localhost:8501).

### 10. (Optional) Start the Next.js Production Frontend
```bash
cd frontend
npm install
npm run dev
```
Access the Next.js application at [http://localhost:3000](http://localhost:3000).

---

## Environment Variables

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `ollama` | Selected LLM backend: `ollama` (local/on-premise) or `openai` (cloud). |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | Base API endpoint for local Ollama instance. |
| `OLLAMA_MODEL` | `llama3.1` | Model tag to load in Ollama (e.g., `llama3.1`, `mistral`). |
| `OPENAI_API_KEY` | `your_openai_api_key_here` | API key required when `LLM_PROVIDER=openai`. |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model identifier for cloud extraction and chat. |
| `NEO4J_URI` | `bolt://localhost:7687` | Bolt protocol connection URI for the Neo4j instance. |
| `NEO4J_USER` | `neo4j` | Database username for Neo4j. |
| `NEO4J_PASSWORD` | `password123` | Database password for Neo4j. |
| `NEO4J_CONNECTION_TIMEOUT` | `5` | Neo4j driver timeout in seconds. |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence Transformer model name for vector embeddings. |
| `HF_HUB_OFFLINE` | `0` | Set to `1` to enforce fully offline mode for HuggingFace embeddings. |
| `MAX_UPLOAD_MB` | `100` | Maximum allowable document upload size in megabytes. |
| `PIPELINE_STATUS_DB` | `data/pipeline_status.sqlite3` | SQLite path for persistent background ingestion tracking. |

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | System health check and service readiness status |
| `POST` | `/auth/login` | Authenticate user and receive JWT bearer token |
| `GET` | `/auth/me` | Fetch identity and role information for current user |
| `POST` | `/ingest` | Upload new PDF/CSV document and trigger asynchronous ingestion |
| `GET` | `/pipeline_status/{doc_id}` | Poll progress and stage status of a background ingestion job |
| `POST` | `/assess_location` | Comprehensive multi-well offset hazard and spatial assessment |
| `POST` | `/chat` | Context-aware RAG query over indexed offset well records |
| `GET` | `/wells/nearby` | Retrieve nearby offset wells with interactive Folium map HTML |
| `GET` | `/wells/correlation` | Lithological depth and formation correlation across offset wells |
| `POST` | `/predict_risk` | Random Forest risk classification based on offset parameters |
| `POST` | `/predict_ensemble` | Ensemble (Random Forest + XGBoost) risk prediction with breakdown |
| `GET` | `/model/feature_importances` | Feature attribution and importance ranking for risk models |
| `GET` | `/knowledge/browse` | Search and browse indexed technical well logs and lessons learned |
| `GET` | `/knowledge/event_types` | List all unique drilling event categories present in graph |
| `GET` | `/knowledge/formations` | Retrieve distinct formation names and geological tops |
| `POST` | `/realtime/start` | Launch real-time drilling telemetry simulation for a target well |
| `POST` | `/realtime/stop` | Stop active real-time drilling simulation |
| `GET` | `/realtime/snapshot` | Fetch the latest telemetry snapshot and parameter readings |
| `WS` | `/ws/realtime` | WebSocket endpoint for low-latency real-time telemetry streaming |
| `GET` | `/sse/realtime` | Server-Sent Events stream for telemetry data |
| `GET` | `/alerts/active` | Retrieve active threshold and hazard alerts from alert engine |
| `POST` | `/alerts/{alert_id}/dismiss`| Acknowledge and dismiss an active drilling alert |
| `POST` | `/reports/generate` | Generate and download a formatted PDF Risk Assessment Report |

---

## License and Credits

- **Development Team:** Well-Sight
- **Initiative:** Developed for **Smart India Hackathon** in collaboration with **Oil India Limited**.
- **License:** Internal Enterprise / Academic Evaluation License.
