# API Module Documentation (`api/`)

The `api/` module provides the central FastAPI backend service for the **eRTMAC-NWIS** (Near-Well Intelligence System) platform. It orchestrates the entire intelligence lifecycle: asynchronous document ingestion, durable pipeline job tracking, knowledge extraction, graph database synchronization (Neo4j), vector similarity search (FAISS), predictive machine learning (Random Forest & Ensemble models), location-scoped RAG (Retrieval-Augmented Generation), real-time drilling telemetry simulation with proactive alert detection, JWT authentication, and automated PDF engineering report generation.

---

## 1. Directory Structure

```
api/
├── __init__.py        # Package initializer
├── job_store.py       # SQLite-backed durable pipeline job status store
└── main.py            # FastAPI main application, routes, models & middleware
```

---

## 2. File Descriptions & Key Components

### [job_store.py](file:///d:/PROJECTS/well-sight/api/job_store.py)
Provides durable SQLite-backed storage for asynchronous document ingestion jobs. While [main.py](file:///d:/PROJECTS/well-sight/api/main.py) maintains an in-memory cache for ultra-fast reads, `JobStore` ensures that ingestion progress, errors, and metadata survive server reloads, worker crashes, and can be queried safely across processes.

- **Class [`JobStore`](file:///d:/PROJECTS/well-sight/api/job_store.py#L16-L56)**:
  - `__init__(path="data/pipeline_status.sqlite3")`: Initializes the SQLite database file and creates the `pipeline_jobs` table (`doc_id TEXT PRIMARY KEY`, `status_json TEXT NOT NULL`, `updated_at TEXT NOT NULL`) if not already present.
  - `_connection()`: Context manager handling database connection lifecycle, committing transactions on success and executing rollbacks upon errors.
  - `set(doc_id: str, status: dict[str, Any]) -> dict[str, Any]`: Atomically upserts the job status payload with an ISO UTC timestamp into the SQLite store and returns the persisted record.
  - `get(doc_id: str) -> dict[str, Any] | None`: Retrieves and deserializes the JSON status payload for a specific `doc_id`, or returns `None` if not found.

### [main.py](file:///d:/PROJECTS/well-sight/api/main.py)
The primary application entrypoint hosting the FastAPI router, middleware configurations, Pydantic validation schemas, background pipeline execution, ML inference fallbacks, WebSocket/SSE streaming endpoints, and service integrations.

- **Configuration & Middleware**:
  - `CORSMiddleware`: Permits cross-origin requests from web frontends (e.g., Streamlit, React dashboards).
  - Configurable limits: `MAX_UPLOAD_MB` (default 100MB), `ALLOWED_UPLOAD_EXTENSIONS` (`.pdf`, `.csv`).
  - Durable job store integration: Uses environment variable `PIPELINE_STATUS_DB` or falls back to `data/pipeline_status.sqlite3`.
  - Global singletons: `search_index` ([FAISSIndex](file:///d:/PROJECTS/well-sight/search/faiss_index.py)), `_simulator` ([DrillingSimulator](file:///d:/PROJECTS/well-sight/realtime/simulator.py)), and `_alert_engine` ([AlertEngine](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py)).

- **Pydantic Schemas**:
  - [`RAGQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L64-L69): Natural language query with optional geospatial bounding (`lat`, `lon`, `radius_km`).
  - [`RiskQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L70-L76): Core parameters for ML risk prediction (`total_depth`, `num_offset_wells`, `num_offset_kicks`, `num_offset_losses`, `avg_offset_npt`).
  - [`LocationQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L77-L98): Enriched location input with field validators (`lat` within [-90, 90], `lon` within [-180, 180], `radius_km`, `total_depth`, `target_formation`, `planned_mud_weight_ppg`, `well_trajectory`, `num_casing_strings`).
  - [`SimulatorConfig`](file:///d:/PROJECTS/well-sight/api/main.py#L621-L631): Drilling simulator control parameters (`well_id`, `start_depth`, `target_depth`, `base_rop`, `interval_sec`, optional `lat`, `lon`, `radius_km`).
  - [`LoginRequest`](file:///d:/PROJECTS/well-sight/api/main.py#L974-L977): Credentials payload (`username`, `password`).

- **Key Helper Functions**:
  - [`pipeline_task(file_path, doc_id)`](file:///d:/PROJECTS/well-sight/api/main.py#L102-L167): Background task executing all 6 ingestion stages sequentially with status reporting at each step.
  - [`_heuristic_risk_assessment(stats, req)`](file:///d:/PROJECTS/well-sight/api/main.py#L351-L431): Multi-factor weighted scoring fallback algorithm used when trained ML models are unavailable. Evaluates kick counts, blowout history, stuck pipe incidents, lost circulation, high NPT averages, well depth, reactive shales, narrow mud weight windows, and total event density.
  - [`_compute_risk_factors(stats, req)`](file:///d:/PROJECTS/well-sight/api/main.py#L433-L506): Categorizes and ranks specific drilling hazards by severity (`critical`, `high`, `medium`, `low`).

### [__init__.py](file:///d:/PROJECTS/well-sight/api/__init__.py)
Package marker exposing the `api` module to Python import paths.

---

## 3. Background Ingestion Pipeline

When a file is submitted to `POST /ingest`, FastAPI writes the upload to `data/raw_uploads/` and launches [`pipeline_task`](file:///d:/PROJECTS/well-sight/api/main.py#L102-L167) via `BackgroundTasks`. The pipeline executes across 6 distinct stages, writing progress to [`JobStore`](file:///d:/PROJECTS/well-sight/api/job_store.py) at each checkpoint:

```mermaid
flowchart TD
    A["Client Upload (POST /ingest)"] --> B["Save to data/raw_uploads/ & Enqueue Job"]
    B --> C["Stage 1: Parsing Document (10%)<br/>process_document()"]
    C --> D["Stage 2: LLM Data Extraction (30%)<br/>process_raw_json()"]
    D --> E["Stage 3: Loading to Graph DB (50%)<br/>load_well_to_graph() & compute_offset_edges()"]
    E --> F["Stage 4: Updating Vector Index (70%)<br/>build_index_from_structured() & search_index.load()"]
    F --> G["Stage 5: Training Risk Model (90%)<br/>build_feature_table() & train_risk_model()"]
    G --> H["Stage 6: Pipeline Complete (100%)<br/>Status: 'done'"]

    C -.->|"On Failure"| Err["Status: 'error' (Saved to SQLite)"]
    D -.->|"On Failure"| Err
    E -.->|"On Failure"| Err
    F -.->|"On Failure"| Err
    G -.->|"On Failure"| Err
```

---

## 4. API Endpoint Reference

| HTTP Method | Endpoint Path | Description | Request Body / Params | Auth Required |
|:---|:---|:---|:---|:---:|
| `GET` | `/` | Root service status and welcome message. | None | No |
| `GET` | `/health` | Lightweight liveness probe (does not depend on external services). | None | No |
| `GET` | `/ready` | Readiness check inspecting vector index status, Neo4j, and LLM readiness. | None | No |
| `POST` | `/ingest` | Uploads PDF/CSV document, assigns `doc_id`, and initiates background pipeline. | Multipart `file` (`.pdf`, `.csv`) | No |
| `GET` | `/pipeline_status/{doc_id}` | Fetches current ingestion progress and stage for a document. | Path parameter `doc_id` | No |
| `GET` | `/wells/nearby` | Returns offset wells within radius and Folium map HTML. | Query params: `lat`, `lon`, `radius_km` | No |
| `POST` | `/assess_location` | Unified assessment: discovers offset wells, computes 18 metrics, predicts risk with ML / heuristic fallback, and identifies ranked risk factors. | JSON [`LocationQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L77-L98) | No |
| `POST` | `/chat` | Location-scoped or global RAG query using FAISS vector retrieval and LLM completion. | JSON [`RAGQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L64-L69) | No |
| `POST` | `/predict_risk` | Predicts risk category and NPT hours using trained Random Forest model. | JSON [`RiskQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L70-L76) | No |
| `POST` | `/predict_ensemble` | Multi-model ensemble risk and NPT prediction. | JSON [`RiskQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L70-L76) | No |
| `GET` | `/model/feature_importances` | Returns feature importance scores from the trained Random Forest model. | None | No |
| `POST` | `/realtime/start` | Initializes drilling simulator and loads offset baselines for proximity alerts. | JSON [`SimulatorConfig`](file:///d:/PROJECTS/well-sight/api/main.py#L621-L631) | No |
| `POST` | `/realtime/stop` | Stops the running drilling simulation. | None | No |
| `GET` | `/realtime/snapshot` | Returns a single telemetry snapshot point with evaluated alerts. | None | No |
| `WS` | `/ws/realtime` | WebSocket endpoint streaming continuous drilling telemetry and alert evaluations. | WebSocket connection | No |
| `GET` | `/sse/realtime` | Server-Sent Events (SSE) stream for real-time telemetry and alerts. | None (SSE client) | No |
| `GET` | `/alerts/active` | Retrieves all currently active and unacknowledged alerts. | None | No |
| `GET` | `/alerts/history` | Retrieves historical log of generated alerts. | Query param: `limit` (default: 50) | No |
| `POST` | `/alerts/{alert_id}/dismiss` | Dismisses and acknowledges an active alert by ID. | Path parameter `alert_id` | No |
| `GET` | `/wells/correlation` | Returns depth-aligned formation lithologies, event markers, and casing programs across offset wells. | Query params: `lat`, `lon`, `radius_km` | No |
| `GET` | `/knowledge/browse` | Searches structured event records and lessons learned in Neo4j with filtering. | Query params: `event_type`, `formation`, `well_id`, `limit` | No |
| `GET` | `/knowledge/event_types` | Returns all distinct event types and their counts from the knowledge graph. | None | No |
| `GET` | `/knowledge/formations` | Returns all distinct geological formations and lithologies from the graph. | None | No |
| `POST` | `/auth/login` | Authenticates user credentials and issues a signed JWT Bearer access token. | JSON [`LoginRequest`](file:///d:/PROJECTS/well-sight/api/main.py#L974-L977) | No |
| `GET` | `/auth/me` | Returns profile and role information for the authenticated user. | Bearer Token in `Authorization` header | **Yes** (`Bearer JWT`) |
| `POST` | `/reports/generate` | Generates and downloads a comprehensive PDF assessment report (`nwis_assessment_report.pdf`). | JSON [`LocationQuery`](file:///d:/PROJECTS/well-sight/api/main.py#L77-L98) | No |

---

## 5. Running the API

### Prerequisites
Ensure all required environment variables are set in your `.env` file or environment (e.g. `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `OPENAI_API_KEY` or custom LLM endpoint configurations).

### Start the Development Server

From the project root directory:

```powershell
uvicorn api.main:app --reload
```

To run on a specific host and port:

```powershell
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
```

### Interactive Documentation
Once started, access the interactive OpenAPI documentation:
- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
