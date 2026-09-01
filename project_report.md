# eRTMAC-NWIS: Nearby Wells Intelligence System

## An AI-Powered Offset Well Knowledge and Decision Support Platform for Drilling Operations

**Problem Statement ID:** 26121  
**Organization:** Oil India Limited  
**Category:** Software | **Theme:** Smart Automation  
**Team:** Well-Sight

---

## Table of Contents

1. [Problem Statement Analysis](#1-problem-statement-analysis)
2. [Our Solution: eRTMAC-NWIS](#2-our-solution-ertmac-nwis)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [How NWIS Tackles Each Problem](#5-how-nwis-tackles-each-problem)
6. [Solution Implementation Details](#6-solution-implementation-details)
7. [Risk Prediction Engine](#7-risk-prediction-engine)
8. [Data Flow Pipeline](#8-data-flow-pipeline)
9. [Feature Engineering & ML Model](#9-feature-engineering--ml-model)
10. [User Interface & Dashboard](#10-user-interface--dashboard)
11. [Research Foundations](#11-research-foundations)
12. [Impact & Benefits](#12-impact--benefits)
13. [Future Roadmap](#13-future-roadmap)

---

## 1. Problem Statement Analysis

### The Current Challenge at Oil India Limited

Oil India Limited's digital real-time monitoring system (**eRTMAC**) provides live drilling data, but critical historical knowledge remains **fragmented** across thousands of documents, individual experience, and siloed databases.

```mermaid
graph LR
    A["📄 Well Completion<br>Reports"] --> X["🔍 Manual Search<br>(Hours/Days)"]
    B["📋 Daily Drilling<br>Reports"] --> X
    C["📊 Historical<br>Databases"] --> X
    D["🧠 Individual<br>Experience"] --> X
    X --> Y["⏳ Delayed<br>Decisions"]
    Y --> Z["💰 Increased NPT<br>& Costs"]

    style X fill:#ff6b6b,color:#fff
    style Y fill:#ff6b6b,color:#fff
    style Z fill:#ff6b6b,color:#fff
```

### Key Gaps Identified

| Gap | Impact | NWIS Solution |
|-----|--------|---------------|
| No unified platform for nearby well visualization | Engineers lack spatial context | Interactive geospatial map with offset wells |
| No instant access to historical drilling experiences | Delayed risk identification | RAG-powered knowledge base chat |
| No correlation of drilling parameters across wells | Missed risk patterns | Knowledge graph with cross-well analysis |
| No proactive alerts for known hazard zones | Reactive instead of proactive | ML-driven risk prediction engine |
| Manual search through historical reports | Hours wasted per decision | AI-powered document ingestion & extraction |

---

## 2. Our Solution: eRTMAC-NWIS

**eRTMAC-NWIS** (Nearby Wells Intelligence System) is a standalone AI/ML-enabled decision-support platform that serves as **institutional memory** for drilling operations.

### Core Capabilities

```mermaid
mindmap
  root["eRTMAC-NWIS"]
    ("🤖 AI/NLP Document Processing")
      ["OCR for scanned PDFs"]
      ["LLM-based structured extraction"]
      ["Schema-validated output"]
    ("🗺️ Geospatial Intelligence")
      ["Interactive offset well maps"]
      ["Radius-based well discovery"]
      ["Color-coded risk markers"]
    ("🧠 Knowledge Graph")
      ["Neo4j graph database"]
      ["Well–Formation–Event relationships"]
      ["Spatial offset edge computation"]
    ("🔍 Semantic Search & RAG")
      ["FAISS vector index"]
      ["Location-scoped Q&A"]
      ["Lessons learned retrieval"]
    ("📊 Risk Prediction Engine")
      ["20+ engineered features"]
      ["Random Forest ML model"]
      ["3-tier risk classification"]
      ["Risk factor breakdown"]
```

---

## 3. Technology Stack

### Architecture Layers & Technologies

```mermaid
block-beta
    columns 3
    A["🖥️ Frontend"]:3
    B["Streamlit Dashboard"] C["Folium Maps"] D["Interactive Charts"]
    E["⚡ API Layer"]:3
    F["FastAPI"] G["REST Endpoints"] H["Background Tasks"]
    I["🧠 AI/ML Core"]:3
    J["LLM Extraction<br>(GPT-4o / Llama 3.1)"] K["PaddleOCR"] L["Scikit-learn RF"]
    M["💾 Data Layer"]:3
    N["Neo4j Graph DB"] O["FAISS Vector Index"] P["Sentence Transformers"]

    style A fill:#3498db,color:#fff
    style E fill:#2ecc71,color:#fff
    style I fill:#e74c3c,color:#fff
    style M fill:#f39c12,color:#fff
```

### Complete Technology Breakdown

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | Streamlit | Interactive web dashboard |
| **Maps** | Folium + Leaflet.js | Geospatial offset well visualization |
| **API** | FastAPI + Uvicorn | High-performance REST API backend |
| **LLM** | OpenAI GPT-4o-mini / Ollama Llama 3.1 | Schema-constrained data extraction & RAG chat |
| **OCR** | PaddleOCR + pdf2image | Scanned document text extraction |
| **PDF Parsing** | pdfplumber | Digital PDF text & table extraction |
| **Knowledge Graph** | Neo4j | Well–Formation–Event–Equipment graph |
| **Vector Search** | FAISS + Sentence Transformers (MiniLM) | Semantic similarity search for RAG |
| **ML** | Scikit-learn (Random Forest) | Risk classification & NPT prediction |
| **Data Validation** | JSON Schema + Pydantic | Structured data integrity |
| **Serialization** | joblib | ML model persistence |
| **Language** | Python 3.10+ | Primary implementation language |

### Deployment Flexibility

| Mode | LLM Provider | Description |
|------|-------------|-------------|
| **On-Premise** | Ollama (Llama 3.1) | Fully local, air-gapped deployment — no data leaves OIL network |
| **Cloud** | OpenAI GPT-4o-mini | Higher accuracy extraction via cloud API |

> **Security Note:** The system supports fully on-premise deployment using Ollama, ensuring that sensitive drilling data never leaves Oil India's network infrastructure.

---

## 4. System Architecture

### End-to-End Architecture Diagram

```mermaid
flowchart TB
    subgraph INPUT["📥 Data Ingestion Layer"]
        PDF["PDF Reports<br>(Digital & Scanned)"]
        CSV["CSV Drilling Logs"]
        WCR["Well Completion<br>Reports"]
    end

    subgraph PROCESS["🤖 AI Processing Pipeline"]
        OCR["PaddleOCR<br>(Scanned Docs)"]
        PDFP["pdfplumber<br>(Digital PDFs)"]
        CSVP["CSV Parser<br>(Tabular Data)"]
        ROUTER["Smart Router<br>(Auto-detect format)"]
        LLM["LLM Extraction<br>(GPT-4o / Llama 3.1)"]
        SCHEMA["JSON Schema<br>Validation"]
    end

    subgraph STORAGE["💾 Knowledge Storage Layer"]
        NEO["Neo4j<br>Knowledge Graph"]
        FAISS["FAISS<br>Vector Index"]
        MODELS["ML Models<br>(RF Classifier + Regressor)"]
    end

    subgraph OUTPUT["📊 Intelligence Output Layer"]
        MAP["🗺️ Geospatial<br>Offset Map"]
        RISK["📈 Risk<br>Prediction"]
        CHAT["💬 RAG<br>Knowledge Chat"]
        FACTORS["⚠️ Risk Factor<br>Breakdown"]
    end

    subgraph UI["🖥️ Streamlit Dashboard"]
        TAB1["Location Analysis"]
        TAB2["Ask NWIS"]
        TAB3["Ingest Docs"]
    end

    PDF --> ROUTER
    CSV --> ROUTER
    WCR --> ROUTER
    ROUTER --> OCR
    ROUTER --> PDFP
    ROUTER --> CSVP
    OCR --> LLM
    PDFP --> LLM
    CSVP --> LLM
    LLM --> SCHEMA
    SCHEMA --> NEO
    SCHEMA --> FAISS
    NEO --> MAP
    NEO --> RISK
    FAISS --> CHAT
    NEO --> MODELS
    MODELS --> RISK
    RISK --> FACTORS
    MAP --> TAB1
    RISK --> TAB1
    FACTORS --> TAB1
    CHAT --> TAB2
    ROUTER --> TAB3

    style INPUT fill:#3498db,color:#fff
    style PROCESS fill:#e74c3c,color:#fff
    style STORAGE fill:#f39c12,color:#fff
    style OUTPUT fill:#2ecc71,color:#fff
    style UI fill:#9b59b6,color:#fff
```

---

## 5. How NWIS Tackles Each Problem

### Requirement-to-Solution Mapping

| # | Problem Statement Requirement | NWIS Solution | Module |
|---|-------------------------------|---------------|--------|
| i | AI, NLP, OCR to extract & structure info from reports | PaddleOCR + pdfplumber + LLM schema-constrained extraction | `ingestion/` + `extraction/` |
| ii | Interactive map of nearby wells within user-defined radius | Folium map with color-coded risk markers & adjustable radius slider | `geo/map_view.py` |
| iii | Searchable knowledge repository of events & lessons learned | FAISS vector index + location-scoped RAG chat | `search/` + `/chat` endpoint |
| iv | Correlate geological, drilling & reservoir data across wells | Neo4j knowledge graph with Well→Formation→Event→Equipment relationships | `graph/` |
| v | Predictive analytics for drilling risks | Random Forest classifier (20+ features) with 3-tier risk scoring | `ml/` |
| vi | Real-time alerts & recommendations | Risk factor breakdown with severity ranking + heuristic scoring | `api/main.py` |
| vii | User-friendly dashboard | Streamlit 3-tab interface with metrics, charts, maps & tables | `app/streamlit_app.py` |

### Visual: Solution Coverage

```mermaid
pie title Problem Statement Coverage
    "AI/NLP/OCR Extraction" : 15
    "Geospatial Map" : 15
    "Knowledge Repository" : 15
    "Cross-Well Correlation" : 15
    "Predictive Analytics" : 20
    "Alerts & Recommendations" : 10
    "Dashboard UI" : 10
```

---

## 6. Solution Implementation Details

### 6.1 Document Ingestion Pipeline

The system automatically handles three document types with a smart routing mechanism:

```mermaid
flowchart LR
    FILE["Uploaded<br>File"] --> CHECK{"File<br>Type?"}
    CHECK -->|".csv"| CSV["CSV Parser<br>(100-row chunks)"]
    CHECK -->|".pdf"| DENSITY{"Text<br>Density<br>Check"}
    DENSITY -->|"> 50 chars"| DIG["Digital PDF<br>(pdfplumber)"]
    DENSITY -->|"< 50 chars"| SCN["Scanned PDF<br>(PaddleOCR)"]
    CSV --> RAW["Raw JSON"]
    DIG --> RAW
    SCN --> RAW
    RAW --> LLM["LLM Extraction<br>(Tool Calling)"]
    LLM --> VAL["JSON Schema<br>Validation"]
    VAL --> OUT["Structured<br>Well Record"]

    style OUT fill:#2ecc71,color:#fff
```

### 6.2 Knowledge Graph Schema

```mermaid
erDiagram
    WELL {
        string well_id PK
        string name
        string field_name
        float latitude
        float longitude
        string spud_date
        float total_depth_m
        string wellbore_trajectory
        string rig_type
        float pore_pressure_ppg
        float fracture_gradient_ppg
    }

    FORMATION {
        string name PK
        string lithology
    }

    EVENT {
        string type
        float depth_m
        float mud_weight_ppg
        float npt_hours
        string severity
        string description
    }

    EQUIPMENT {
        string name PK
    }

    CASING {
        string casing_type
        float setting_depth_m
        float size_inches
    }

    WELL ||--o{ EVENT : "EXPERIENCED"
    WELL ||--o{ FORMATION : "PENETRATES"
    WELL ||--o{ EQUIPMENT : "USED"
    WELL ||--o{ CASING : "HAS_CASING"
    WELL }o--o{ WELL : "OFFSET_OF"
```

### 6.3 Semantic Search & RAG Architecture

```mermaid
flowchart TB
    Q["Engineer's Question:<br>'What mud losses occurred<br>near this location?'"] --> EMBED["Sentence Transformer<br>(MiniLM-L6-v2)"]
    EMBED --> SEARCH["FAISS Vector Search<br>(k=3 neighbors)"]
    LOC["Location Filter<br>(lat, lon, radius)"] --> IDS["Nearby Well IDs<br>(Haversine filter)"]
    IDS --> SEARCH
    SEARCH --> CHUNKS["Relevant Document<br>Chunks"]
    CHUNKS --> PROMPT["Contextualized Prompt"]
    PROMPT --> LLM["LLM<br>(GPT-4o / Llama 3.1)"]
    LLM --> ANS["Grounded Answer<br>with Source Attribution"]

    style Q fill:#3498db,color:#fff
    style ANS fill:#2ecc71,color:#fff
```

---

## 7. Risk Prediction Engine

### 7.1 Feature Evolution: From 5 to 20+

Our enhanced risk prediction engine uses **20+ engineered features** extracted from the knowledge graph, compared to traditional approaches that rely on just a handful of manual indicators.

```mermaid
graph LR
    subgraph BEFORE["Before Enhancement"]
        A1["Total Depth"]
        A2["Offset Well Count"]
        A3["Kick Count"]
        A4["Loss Count"]
        A5["Avg NPT"]
    end

    subgraph AFTER["After Enhancement (20+ Features)"]
        B1["Original 5 Features"]
        B2["+ Stuck Pipe Count"]
        B3["+ Blowout Count"]
        B4["+ Mud Weight Range"]
        B5["+ Event Depth Ratio"]
        B6["+ Formation Analysis"]
        B7["+ Lithology Flags"]
        B8["+ Equipment Complexity"]
        B9["+ Distance-Weighted Risk"]
        B10["+ Casing Program"]
        B11["+ Trajectory Encoding"]
        B12["+ Pore Pressure"]
    end

    BEFORE -->|"Enhanced"| AFTER

    style BEFORE fill:#ff6b6b,color:#fff
    style AFTER fill:#2ecc71,color:#fff
```

### 7.2 Complete Feature Table

| # | Feature | Source | Category |
|---|---------|--------|----------|
| 1 | `total_depth` | User input | Well property |
| 2 | `num_offset_wells` | Auto-computed | Spatial |
| 3 | `num_offset_kicks` | Auto-computed | Event history |
| 4 | `num_offset_losses` | Auto-computed | Event history |
| 5 | `avg_offset_npt` | Auto-computed | NPT analysis |
| 6 | `num_offset_stuck_pipe` | Auto-computed | Event history |
| 7 | `num_offset_blowouts` | Auto-computed | Event history |
| 8 | `max_offset_mud_weight` | Auto-computed | Mud properties |
| 9 | `min_offset_mud_weight` | Auto-computed | Mud properties |
| 10 | `mud_weight_range` | Derived | Drilling window |
| 11 | `max_offset_event_depth` | Auto-computed | Depth analysis |
| 12 | `event_depth_ratio` | Derived | Depth relevance |
| 13 | `total_offset_npt` | Auto-computed | NPT analysis |
| 14 | `num_offset_events_total` | Auto-computed | Event density |
| 15 | `num_formations_avg` | Auto-computed | Geological |
| 16 | `has_reactive_shale` | Auto-computed | Lithology risk |
| 17 | `num_equipment_avg` | Auto-computed | Complexity |
| 18 | `num_casing_strings` | User input | Well design |
| 19 | `nearest_offset_distance_km` | Auto-computed | Data confidence |
| 20 | `offset_distance_weighted_risk` | Derived | Spatial risk |
| 21 | `trajectory_encoded` | User input | Well complexity |
| 22 | `pore_pressure_ppg` | Extracted | Pressure regime |
| 23 | `fracture_gradient_ppg` | Extracted | Fracture risk |

### 7.3 ML Model Architecture

```mermaid
flowchart TB
    subgraph INPUT["Input Features (20+)"]
        F1["Well Properties"]
        F2["Offset Event Stats"]
        F3["Mud Weight Analysis"]
        F4["Formation/Lithology"]
        F5["Spatial Features"]
    end

    subgraph TRAINING["Model Training"]
        SPLIT["Stratified<br>Train/Test Split"]
        CLF["Random Forest<br>Classifier<br>(200 trees, balanced)"]
        REG["Random Forest<br>Regressor<br>(200 trees)"]
        CV["Stratified K-Fold<br>Cross-Validation"]
    end

    subgraph OUTPUT["Predictions"]
        PROB["Risk Probability<br>(0.0 – 1.0)"]
        CAT["Risk Category<br>(Low / Medium / High)"]
        NPT["Predicted NPT<br>(hours)"]
        IMP["Feature<br>Importances"]
    end

    INPUT --> SPLIT
    SPLIT --> CLF
    SPLIT --> REG
    CLF --> CV
    CLF --> PROB
    PROB --> CAT
    REG --> NPT
    CLF --> IMP

    style INPUT fill:#3498db,color:#fff
    style TRAINING fill:#e74c3c,color:#fff
    style OUTPUT fill:#2ecc71,color:#fff
```

### 7.4 Three-Tier Risk Classification

| Risk Level | Probability Threshold | Visual Indicator | Action |
|------------|----------------------|------------------|--------|
| 🟢 **Low** | < 0.3 | Green badge | Proceed with standard precautions |
| 🟡 **Medium** | 0.3 – 0.6 | Yellow badge | Enhanced monitoring recommended |
| 🔴 **High** | > 0.6 | Red badge | Mitigation plan required before drilling |

### 7.5 Weighted Heuristic Scoring (Fallback)

When the ML model is not yet trained (cold start), a multi-factor weighted scoring system provides risk assessment:

| Risk Factor | Weight | Condition |
|-------------|--------|-----------|
| Kick History | 30 pts | Any kick events in offset wells |
| Blowout History | 40 pts | Any blowout events (catastrophic) |
| Stuck Pipe Risk | 25 pts | Any stuck pipe events |
| Loss Circulation | 20 pts | More than 2 loss events |
| High NPT Area | 15 pts | Average NPT > 48 hours |
| Deep Well | 10 pts | Target depth > 3,000m |
| Reactive Shale | 10 pts | Offset wells hit shale/clay |
| Narrow Mud Window | 10 pts | Mud weight range < 0.5 ppg |
| High Event Density | 10 pts | More than 5 events nearby |
| **Total Possible** | **170 pts** | |

**Scoring:** ≥ 60 → 🔴 High | ≥ 30 → 🟡 Medium | < 30 → 🟢 Low

---

## 8. Data Flow Pipeline

### Complete Bootstrap Pipeline

```mermaid
flowchart TB
    START["📄 Raw Documents<br>(PDF / CSV)"] --> S1

    S1["Step 1: Smart Ingestion<br>OCR / PDF Parse / CSV Parse"] --> S2
    S2["Step 2: LLM Extraction<br>Schema-validated structured JSON"] --> S3
    S3["Step 3: Knowledge Graph Loading<br>Neo4j: Well → Formation → Event → Equipment"] --> S4
    S4["Step 4: Offset Edge Computation<br>Haversine distance, 10km threshold"] --> S5
    S5["Step 5: Vector Index Building<br>FAISS: lessons learned + event descriptions"] --> S6
    S6["Step 6: ML Feature Engineering<br>20+ features from graph aggregation"] --> S7
    S7["Step 7: Model Training<br>Random Forest Classifier + Regressor"]

    S7 --> READY["✅ System Ready<br>for Location Analysis"]

    style START fill:#3498db,color:#fff
    style READY fill:#2ecc71,color:#fff
```

### Real-Time Location Assessment Flow

```mermaid
sequenceDiagram
    participant E as Engineer
    participant UI as Streamlit Dashboard
    participant API as FastAPI Backend
    participant GEO as Geo Module
    participant NEO as Neo4j Graph
    participant ML as ML Engine

    E->>UI: Enter location, depth, trajectory
    UI->>API: POST /assess_location
    API->>GEO: Find nearby wells (Haversine)
    GEO->>NEO: Query wells, events, formations
    NEO-->>GEO: Well data with events
    GEO-->>API: Nearby wells + offset stats (18 metrics)
    API->>ML: predict_risk(20+ features)
    ML-->>API: Risk probability + NPT + category
    API->>API: Compute risk factors
    API-->>UI: Map + Stats + Risk + Factors
    UI-->>E: Interactive dashboard with risk assessment
```

---

## 9. Feature Engineering & ML Model

### Feature Categories Distribution

```mermaid
pie title Feature Categories (20+ Features)
    "Event History (kicks, losses, stuck pipe, blowouts)" : 5
    "Mud Weight Analysis (max, min, range)" : 3
    "NPT Statistics (avg, total)" : 3
    "Geological Features (formations, lithology, shale)" : 3
    "Spatial Features (distance, weighted risk)" : 3
    "Well Properties (depth, trajectory, casing)" : 4
    "Pressure Regime (pore, fracture gradient)" : 2
```

### Inverse-Distance Weighting

A key innovation in our feature engineering is **inverse-distance weighting** for offset well risk scores:

$$\text{Weighted Risk} = \sum_{i=1}^{N} \frac{R_i}{d_i}$$

Where:
- \(R_i\) = number of hazardous events at offset well \(i\)
- \(d_i\) = distance in km to offset well \(i\) (minimum 0.1 km)

This ensures that **closer wells contribute more** to the risk assessment than distant ones, reflecting geological correlation decay with distance.

---

## 10. User Interface & Dashboard

### Dashboard Layout

The Streamlit dashboard provides three integrated tabs:

| Tab | Purpose | Key Features |
|-----|---------|-------------|
| 📍 **Location Analysis** | Primary risk assessment | Input form, risk metrics, risk factors, offset stats, feature importance chart, interactive map, wells table |
| 💬 **Ask NWIS** | Knowledge base Q&A | Location-scoped RAG chat, source attribution, search scope indicator |
| 📤 **Ingest Docs** | Document upload | PDF/CSV upload with background processing pipeline |

### User Input Fields

| Input | Type | Purpose |
|-------|------|---------|
| Latitude / Longitude | Numeric | Target well location |
| Search Radius (km) | Slider (1–50) | Offset well discovery range |
| Total Depth (m) | Numeric | Planned total depth |
| Target Formation | Dropdown | Primary formation risk factor |
| Planned Mud Weight (ppg) | Numeric | Drilling window analysis |
| Well Trajectory | Dropdown | Directional complexity |
| Number of Casing Strings | Stepper | Well design complexity |

---

## 11. Research Foundations

The design of eRTMAC-NWIS is grounded in established research across multiple domains:

### 11.1 Machine Learning for Drilling Risk Prediction

| Paper / Source | Key Contribution | How We Apply It |
|----------------|-----------------|-----------------|
| **Noshi & Schubert (2018)** — "The Role of Machine Learning in Drilling Operations" (SPE) | Demonstrated Random Forest and ensemble methods for drilling parameter prediction using offset well data | Our RF classifier uses 20+ offset-derived features for risk prediction |
| **Hegde et al. (2020)** — "Use of ML and Data Analytics to Increase Rate of Penetration" (SPE Journal) | Showed ML models trained on offset well data outperform single-well models | Our feature engineering aggregates statistics across all nearby offset wells |
| **Deng et al. (2023)** — "Drilling Risk Assessment using Knowledge Graph and GNN" (NDHU) | Combined knowledge graphs with graph neural networks for interpretable risk prediction | Our Neo4j knowledge graph captures Well→Event→Formation relationships for ML features |

### 11.2 NLP & OCR for Drilling Document Processing

| Paper / Source | Key Contribution | How We Apply It |
|----------------|-----------------|-----------------|
| **Latifat et al. (2023)** — "NLP for Extracting Insights from Drilling Reports" | Demonstrated LLM-based extraction of well metadata from unstructured reports | Our LLM tool-calling pipeline extracts 15+ structured fields from raw text |
| **PaddleOCR (Baidu, 2020)** — "PP-OCR: A Practical OCR System" | High-accuracy OCR with angle classification for document digitization | We use PaddleOCR for scanned PDF processing with angle-aware recognition |
| **Reimers & Gurevych (2019)** — "Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks" | Efficient sentence-level embeddings for semantic similarity | Our FAISS index uses MiniLM (a Sentence-BERT variant) for semantic search |

### 11.3 Knowledge Graphs & Graph Databases in Oil & Gas

| Paper / Source | Key Contribution | How We Apply It |
|----------------|-----------------|-----------------|
| **PetroKGraph (2023)** — "Knowledge Graph Construction for Petroleum" (ACL Anthology) | Domain-specific knowledge graph for geological and drilling data | Our Neo4j graph models Well, Formation, Event, Equipment, and Casing as interconnected nodes |
| **Robinson et al. (2015)** — "Graph Databases" (O'Reilly) | Established patterns for graph-based data modeling and traversal | We use Cypher queries for offset well relationship traversal and feature aggregation |

### 11.4 Retrieval Augmented Generation (RAG)

| Paper / Source | Key Contribution | How We Apply It |
|----------------|-----------------|-----------------|
| **Lewis et al. (2020)** — "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" (NeurIPS) | Foundational RAG architecture combining retrieval with generation | Our /chat endpoint retrieves FAISS chunks and feeds them as context to the LLM |
| **OTC-35856 (2024)** — "RAG for Drilling & Completion Knowledge Management" (Offshore Technology Conference) | Applied RAG to drilling operations for instant knowledge retrieval | Our location-scoped RAG filters results to nearby wells, providing geographically relevant answers |
| **GraphRAG (2024)** — "Dual-layer GraphRAG for Reservoir Engineering" (MDPI Processes) | Combined knowledge graphs with RAG for enhanced domain reasoning | Our system combines Neo4j graph traversal with FAISS vector search for multi-source intelligence |

### 11.5 Geospatial Analysis in Drilling

| Paper / Source | Key Contribution | How We Apply It |
|----------------|-----------------|-----------------|
| **Haversine Formula** — Standard great-circle distance computation | Accurate distance calculation on Earth's surface for well proximity | Our offset edge computation uses Haversine for well-to-well distance calculation |
| **Tobler's First Law of Geography (1970)** | "Near things are more related than distant things" | Our inverse-distance weighting gives closer offset wells higher influence on risk scores |

---

## 12. Impact & Benefits

### Quantified Value Proposition

```mermaid
graph TB
    subgraph BEFORE["❌ Current State"]
        B1["Manual report search:<br>2–4 hours per well"]
        B2["Risk assessment:<br>Based on individual memory"]
        B3["Knowledge access:<br>Fragmented across silos"]
        B4["Decision speed:<br>Reactive, delayed"]
    end

    subgraph AFTER["✅ With NWIS"]
        A1["Automated extraction:<br>Minutes per document"]
        A2["Risk assessment:<br>ML-powered, 20+ features"]
        A3["Knowledge access:<br>Unified searchable platform"]
        A4["Decision speed:<br>Proactive, real-time"]
    end

    B1 -.->|"10x faster"| A1
    B2 -.->|"Data-driven"| A2
    B3 -.->|"Centralized"| A3
    B4 -.->|"Proactive"| A4

    style BEFORE fill:#ff6b6b,color:#fff
    style AFTER fill:#2ecc71,color:#fff
```

### Key Benefits

| Metric | Impact |
|--------|--------|
| **Time Saved** | Reduce offset well research from hours to seconds |
| **Risk Visibility** | 20+ features vs. manual intuition-based assessment |
| **Knowledge Retention** | Institutional memory preserved digitally, not dependent on individuals |
| **Decision Quality** | Data-driven 3-tier risk classification with factor breakdown |
| **Deployment** | On-premise capable — no sensitive data leaves OIL network |
| **Scalability** | Handles growing well count with Neo4j graph + FAISS index |

---

## 13. Future Roadmap

```mermaid
timeline
    title eRTMAC-NWIS Evolution Roadmap
    section Phase 1 (Current)
        Document Ingestion : OCR + PDF + CSV
        Knowledge Graph : Neo4j with offset edges
        Risk Prediction : Random Forest (20+ features)
        Dashboard : Streamlit 3-tab UI
    section Phase 2 (Next)
        eRTMAC Integration : Real-time data stream ingestion
        Advanced ML : Gradient Boosting + SHAP explainability
        Proactive Alerts : Depth-triggered notifications during drilling
        Multi-field Support : Cross-field formation correlation
    section Phase 3 (Future)
        Graph Neural Networks : GNN-based risk prediction on knowledge graph
        Real-time Sensor Fusion : Live mud weight, torque, pressure monitoring
        Digital Twin : Virtual well simulation using offset data
        Mobile App : Field-accessible dashboard for rig personnel
```

---

## Summary

**eRTMAC-NWIS** transforms Oil India Limited's fragmented drilling knowledge into a unified, AI-powered intelligence platform. By combining:

- **🤖 AI/NLP/OCR** for automated document processing
- **🗺️ Geospatial intelligence** for offset well visualization
- **🧠 Knowledge graphs** for cross-well correlation
- **📊 Machine learning** for predictive risk analytics
- **🔍 RAG** for instant knowledge retrieval

...the system delivers **proactive, data-driven decision support** that reduces Non-Productive Time, improves drilling safety, and preserves institutional knowledge for Oil India Limited's drilling operations.

---

*eRTMAC-NWIS — Turning Historical Drilling Knowledge into Predictive Intelligence*
