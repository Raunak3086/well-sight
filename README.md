# eRTMAC-NWIS — Nearby Wells Intelligence System (Well-Sight)

An enterprise-grade Nearby Wells Intelligence System designed for drilling engineers, geoscientists, and operations teams to analyze historical well data from scattered PDFs (well completion reports, end-of-well reports, daily drilling logs, etc.).

NWIS transforms unstructured documents into a queryable vector knowledge base, an interactive Neo4j knowledge graph, geospatial offset maps, ML-driven drilling risk prediction, and real-time WITSML-style telemetry simulation with live alerts.

---

## 🚀 Key Features

- **Document Ingestion & OCR**: Hybrid processing of PDF and CSV reports with `pdfplumber`, `PaddleOCR`, and `pdf2image`.
- **LLM Structured Extraction**: Strict JSON Schema extraction extracting well headers, lithology/formations, casing programs, drilling fluids/mud, NPT incidents, and lessons learned (supporting Ollama / OpenAI / Gemini).
- **Knowledge Graph (Neo4j)**: Graph database modeling relationships between `Well`, `Formation`, `Incident`, `Interval`, `Equipment`, `Fluid`, and spatial offset links (`IS_OFFSET_OF`).
- **Semantic Vector Search & RAG**: Hybrid search with FAISS, `sentence-transformers` / Ollama / Gemini embeddings, combined with graph context for grounded Q&A.
- **Geospatial Offset Analysis**: Interactive map views, offset distance rings, geological cross-sections, and offset statistics.
- **Predictive Risk & ML Ensemble**: Machine learning models (Random Forest, XGBoost ensemble) predicting stuck pipe, lost circulation, well control risks, and NPT severity.
- **Automated PDF Assessment Reports**: Generate executive drilling risk & offset well summary PDF reports using `reportlab`.
- **Real-Time Telemetry & Alerting**: Real-time simulated WITSML drilling feed over WebSockets with threshold-based and predictive risk alert engine.
- **Dual Frontends**:
  - **Modern Next.js Dashboard** (`/frontend`): Tailwind CSS, React-Leaflet, Recharts, and interactive real-time telemetry panels.
  - **Streamlit Prototype** (`/app`): Fast, self-contained Python dashboard for quick exploration.

---

## 🛠️ Architecture & Tech Stack

| Layer | Technologies |
|---|---|
| **Backend & API** | FastAPI, Uvicorn, Pydantic v2, Python-Multipart, PyJWT |
| **Ingestion & Extraction** | `pdfplumber`, `paddleocr`, `paddlepaddle`, `pdf2image`, Ollama / OpenAI API |
| **Knowledge Graph** | Neo4j (Cypher queries, Graph Database) |
| **Search & Embeddings** | FAISS, `sentence-transformers` (BGE-M3), Gemini Cloud Embeddings fallback |
| **Machine Learning** | `scikit-learn`, `xgboost`, `joblib`, `pandas`, `numpy` |
| **Reporting & Geo** | `reportlab`, `folium` |
| **Frontends** | Next.js 15 (Turbopack, TypeScript, Tailwind CSS, Leaflet) & Streamlit |

---

## 📋 Prerequisites

- **Python 3.10+**
- **Node.js 18+** & `npm` (for Next.js frontend)
- **Docker** (for Neo4j graph database)
- **Ollama** (optional, for local LLMs such as `llama3.1` and `bge-m3`) or an **OpenAI / Gemini API Key**

---

## 🐳 Neo4j Setup via Docker

Run the following command to spin up a Neo4j Community instance with APOC plugins:

```bash
docker run -d \
  --name well-sight-neo4j \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/password \
  -e NEO4J_PLUGINS='["apoc"]' \
  neo4j:5-community
```

- **Neo4j Browser UI**: [http://localhost:7474](http://localhost:7474)
- **Bolt Connection URI**: `bolt://localhost:7687`
- **Username**: `neo4j`
- **Password**: `password`

*(Update username and password in `.env` if changed)*

---

## ⚙️ Configuration (.env)

Create a `.env` file in the root directory by copying `.env.example`:

```bash
cp .env.example .env
```

Example configuration:

```env
# Neo4j Settings
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=password
NEO4J_CONNECTION_TIMEOUT=5

# LLM Provider: "ollama" (local) or "openai" (cloud)
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=llama3.1

# OpenAI Settings (if LLM_PROVIDER=openai)
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini

# Embeddings (Local Ollama with automatic Gemini Cloud API fallback)
USE_LOCAL_OLLAMA_EMBED=1
OLLAMA_EMBED_BASE_URL=http://localhost:11434/v1
OLLAMA_EMBED_MODEL=bge-m3

# Gemini Cloud API (Fallback or standalone)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_EMBEDDING_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
GEMINI_EMBEDDING_MODEL=text-embedding-004

# API Runtime Settings
MAX_UPLOAD_MB=100
PIPELINE_STATUS_DB=data/pipeline_status.sqlite3
```

---

## 📦 Installation

### 1. Python Environment Setup

```bash
# Create and activate virtual environment
python -m venv venv

# Windows (PowerShell)
.\venv\Scripts\Activate.ps1
# Linux/macOS
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Next.js Frontend Setup

```bash
cd frontend
npm install
cd ..
```

---

## ⚡ Quickstart & Data Bootstrapping

If you do not have raw historical PDF files yet, generate realistic synthetic Indian basin well data (Upper Assam, Assam-Arakan, Cambay, KG Basin):

```bash
# Generate synthetic structured well data
python generate_synthetic_indian_wells.py --num_wells 150 --out data/structured
```

Run the end-to-end bootstrap pipeline to load structured data into Neo4j, compute spatial offset edges, generate the FAISS search index, and train the risk models:

```bash
python bootstrap.py
```

---

## ▶️ Running the Application

### 1. Start the Backend API (FastAPI)

```bash
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
```
- **API Documentation (Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

### 2. Start the Frontend

#### Option A: Modern Next.js Dashboard (Recommended)
```bash
cd frontend
npm run dev
```
- Access at [http://localhost:3000](http://localhost:3000)

#### Option B: Streamlit App
```bash
streamlit run app/streamlit_app.py
```
- Access at [http://localhost:8501](http://localhost:8501)

---

## 🧪 Testing

Run test suites using `pytest`:

```bash
pytest tests/
```

---

## 📂 Project Structure

```
well-sight/
├── api/                   # FastAPI application, routes, and WebSocket telemetry
├── app/                   # Streamlit dashboard interface
├── auth/                  # JWT authentication and RBAC
├── data/                  # Raw uploads, structured JSONs, models, and indexes
├── extraction/            # LLM-based structured extraction pipelines
├── frontend/              # Next.js TypeScript web application
├── geo/                   # Geospatial calculations, Folium map rendering
├── graph/                 # Neo4j schema, indexers, offset edge builders
├── ingestion/             # PDF/CSV document parsing and OCR router
├── ml/                    # Feature engineering, Random Forest & XGBoost risk models
├── realtime/              # Drilling simulator and real-time alert engine
├── reports/               # Automated PDF report generation (ReportLab)
├── search/                # FAISS vector store and semantic search
├── tests/                 # Unit and integration test suites
├── bootstrap.py           # Pipeline bootstrap script
├── generate_synthetic_indian_wells.py # Synthetic well data generator
└── requirements.txt       # Python dependencies
```
