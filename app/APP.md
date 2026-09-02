# Frontend Application Documentation (`app/`)

## 1. Overview

The `app/` module serves as the primary user-facing presentation layer for the **eRTMAC-NWIS (Nearby Wells Intelligence System)**. Built with [Streamlit](https://streamlit.io/), the web application allows drilling engineers, geoscientists, and drilling superintendents to interactively:
- Analyze risk profiles of planned drilling locations using geospatial queries and machine learning models.
- Query historical drilling problems, operational logs, and lessons learned through a semantic RAG (Retrieval-Augmented Generation) chat interface with optional spatial scoping.
- Ingest new unstructured drilling reports (PDF) and structured data files (CSV) into the knowledge base and graph storage.

```mermaid
graph TD
    User([Drilling Engineer / User]) <-->|Browser UI| StreamlitApp["Streamlit Frontend (app/streamlit_app.py)"]
    StreamlitApp <-->|POST /assess_location| FastAPIServer["FastAPI Backend (:8000)"]
    StreamlitApp <-->|GET /model/feature_importances| FastAPIServer
    StreamlitApp <-->|POST /chat| FastAPIServer
    StreamlitApp <-->|POST /ingest| FastAPIServer
```

---

## 2. Directory Structure

```
app/
├── __init__.py          # Module initialization file
└── streamlit_app.py     # Main Streamlit application frontend (~330 lines)
```

### File Summary

| File | Purpose | Lines of Code | Key Components |
| :--- | :--- | :--- | :--- |
| `__init__.py` | Package marker | 0 | Enables importing from the `app` namespace. |
| `streamlit_app.py` | UI Entry point & controller | ~330 | Multi-tab UI layout, state synchronization, REST API integration, Folium map rendering, and responsive charting. |

---

## 3. Architecture & Session State Management

The frontend communicates with the NWIS FastAPI backend server over HTTP/REST (`http://localhost:8000`).

### Session State Synchronization

Streamlit re-executes the entire script on each user interaction. To provide a seamless workflow across tabs, location parameters configured in **Tab 1 (Location Analysis)** are automatically stored in `st.session_state` and inherited by **Tab 2 (Ask NWIS)** for localized question answering.

```mermaid
sequenceDiagram
    autonumber
    actor Engineer as Drilling Engineer
    participant Tab1 as Tab 1: Location Analysis
    participant State as st.session_state
    participant Tab2 as Tab 2: Ask NWIS
    participant API as FastAPI Backend

    Engineer->>Tab1: Inputs Lat, Lon, Radius & clicks "Analyze Location"
    Tab1->>State: Store location_set=True, loc_lat, loc_lon, loc_radius
    Tab1->>API: POST /assess_location
    API-->>Tab1: Risk metrics, features, map HTML, nearby wells
    Tab1-->>Engineer: Render visualizations & analytics

    Engineer->>Tab2: Switches to "Ask NWIS" tab
    Tab2->>State: Read location_set, loc_lat, loc_lon, loc_radius
    Tab2-->>Engineer: Display active location scope badge
    Engineer->>Tab2: Submits query with "Scope to nearby wells only" ON
    Tab2->>API: POST /chat (query + lat, lon, radius_km)
    API-->>Tab2: Contextualized answer with offset-scoped sources
    Tab2-->>Engineer: Render answer & source documents
```

### Session State Schema

| State Key | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `st.session_state.location_set` | `bool` | `False` | Flag indicating whether a target location has been analyzed. |
| `st.session_state.loc_lat` | `float` | `27.4728` | Target latitude (default: Assam Shelf area). |
| `st.session_state.loc_lon` | `float` | `94.9120` | Target longitude (default: Assam Shelf area). |
| `st.session_state.loc_radius` | `float` | `10.0` | Search radius in kilometers. |

---

## 4. UI Tabs & Feature Breakdown

The application is structured into three main tabs using `st.tabs(["📍 Location Analysis", "💬 Ask NWIS", "📤 Ingest Docs"])`.

### Tab 1: 📍 Location Analysis

The Location Analysis tab provides a comprehensive risk assessment workbench for planned wells.

#### 1. Input Panel (Left Column)
- **Target Location**:
  - `Latitude` (`st.number_input`, key: `la_lat`, default: `27.4728`)
  - `Longitude` (`st.number_input`, key: `la_lon`, default: `94.9120`)
  - `Search Radius (km)` (`st.slider`, key: `la_rad`, range: `1.0` to `50.0`, default: `10.0`)
  - `Total Depth (m)` (`st.number_input`, key: `la_dep`, default: `3000.0`)
- **Well Parameters (Optional)**:
  - `Target Formation` (`st.selectbox`, options: `""`, `sandstone`, `shale`, `limestone`, `carbonate`, `dolomite`, `other`)
  - `Planned Mud Weight (ppg)` (`st.number_input`, range: `0.0` to `25.0`)
  - `Well Trajectory` (`st.selectbox`, options: `""`, `vertical`, `directional`, `horizontal`, `ERD`)
  - `Number of Casing Strings` (`st.number_input`, range: `0` to `10`)
- **Action**: `🔍 Analyze Location` primary button.

#### 2. Analysis Results (Right Column)
When triggered, the app queries `POST /assess_location` and optionally `GET /model/feature_importances`, displaying:

- **Risk Prediction Metrics**:
  - **Risk Probability**: ML classification probability (`%`) or heuristic risk score.
  - **Predicted NPT**: Non-Productive Time estimation in hours.
  - **Risk Category**: Color-coded alert badge (`Low` 🟢, `Medium` 🟡, `High` / `Critical` 🔴).
  - Informational banners for heuristic fallback or model notes.
- **Risk Factors**: Detailed breakdown of active drilling hazards (e.g., historical kicks, high NPT, narrow mud windows) labeled with severity indicators (🔴 Critical, 🟠 High, 🟡 Medium, 🟢 Low).
- **Auto-Computed Core Features**: 5-column metric grid displaying:
  - `Offset Wells` count
  - `Kicks` recorded in offset area
  - `Losses` recorded in offset area
  - `Avg NPT (hrs)`
  - `Total Depth (m)`
- **Enhanced Offset Analysis**: 10 enriched offset parameters across 2 metric rows:
  - Row 1: `Stuck Pipe` count, `Blowouts` count, `Mud Wt Range (ppg)`, `Total NPT (hrs)`, `Event Count`.
  - Row 2: `Avg Formations`, `Reactive Shale` presence (`Yes ⚠️` / `No`), `Max Event Depth (m)`, `Nearest Well (km)`, `Distance-Weighted Risk`.
- **Feature Importance Chart**: Top 10 predictive features visualized in a horizontal/vertical bar chart fetched dynamically from `/model/feature_importances`.
- **Interactive Folium Map**: Rendered via `st.components.v1.html`, displaying the planned well coordinates, offset well pins, risk color codes, and buffer radii.
- **Nearby Wells Detail Table**: Interactive `st.dataframe` listing offset wells, distances, depths, formations, mud weights, and comma-separated event history.

> [!NOTE]
> **Screenshot Placeholder — Location Analysis Tab**
>
> *Insert UI screenshot showing the two-column layout with the target coordinate input form on the left and the risk assessment metrics, feature importance bar chart, interactive Folium map, and offset wells data table on the right.*

---

### Tab 2: 💬 Ask NWIS (Knowledge Base Chat)

A natural-language conversational interface for querying historical drilling reports, incident logs, and offset well operations.

#### Features & Controls
- **Location Scope Toggle (`st.toggle`)**:
  - **ON**: Constrains the semantic RAG search to only those wells situated within the radius specified in Tab 1. Displays an informative badge with active coordinates and radius.
  - **OFF**: Queries the global knowledge base across all ingested wells and documents.
  - Warning banner if toggled ON without a previously set location in Tab 1.
- **Query Input**: `st.text_input` for technical queries (e.g., *"What caused stuck pipe in nearby wells below 2500m?"*).
- **Responses & Provenance**:
  - Direct synthesized LLM response.
  - **Sources**: List of source documents and report references.
  - **Search Scope**: Scope metadata (e.g., `radius: 10km around (27.4728, 94.9120)` vs. `global`).

> [!NOTE]
> **Screenshot Placeholder — Ask NWIS Chat Tab**
>
> *Insert UI screenshot showing the chat interface with the "Scope to nearby wells only" toggle enabled, the target coordinates banner, an example query on mud weight and loss zones, and the resulting answer with citation pills.*

---

### Tab 3: 📤 Ingest Docs (Document Ingestion)

Allows operators and data engineers to ingest new drilling documents into the NWIS backend without command-line access.

#### Features & Controls
- **File Uploader (`st.file_uploader`)**: Supports Daily Drilling Reports (DDR), End of Well Reports (EOWR), and structured datasets in `.pdf` and `.csv` formats.
- **Processing Trigger**: `Upload & Process` button sending a multipart form request to `POST /ingest`.
- **Status Feedback**: Interactive spinner followed by success confirmation banner or detailed error messages.

> [!NOTE]
> **Screenshot Placeholder — Ingest Docs Tab**
>
> *Insert UI screenshot showing the drag-and-drop file uploader accepting a drilling PDF/CSV report with the upload progress indicator and success message alert.*

---

## 5. API Integration Reference

`streamlit_app.py` communicates with the following FastAPI backend endpoints:

| Endpoint | Method | Payload / Format | Frontend Purpose |
| :--- | :--- | :--- | :--- |
| `/assess_location` | `POST` | JSON: `lat`, `lon`, `radius_km`, `total_depth`, optional: `target_formation`, `planned_mud_weight_ppg`, `well_trajectory`, `num_casing_strings` | Retrieves offset wells, calculated risk metrics, risk factors, feature statistics, and rendered map HTML. |
| `/model/feature_importances` | `GET` | None | Retrieves feature importance coefficients for the trained ML risk model. |
| `/chat` | `POST` | JSON: `query`, optional: `lat`, `lon`, `radius_km` | Performs semantic search and LLM Q&A scoped to offset or global documents. |
| `/ingest` | `POST` | Multipart/Form: `file` (PDF or CSV) | Uploads and parses new well documents into the vector and graph stores. |

---

## 6. Error Handling & Resilience

The frontend implements comprehensive client-side error handling:
- **Timeouts**: Configured request timeouts (`30s` for queries/analysis, `60s` for ingestion) with user-friendly timeout notices.
- **API Error Extraction**: Inspects HTTP error responses and parses the backend `detail` message from FastAPI before presenting standard error banners.
- **Graceful Fallbacks**:
  - Missing or untrained ML models silently bypass feature importance charting while continuing to display heuristic risk values.
  - Missing map HTML or empty well results render informational notices rather than failing.

---

## 7. Dependencies & Prerequisites

The frontend requires the following Python libraries:

| Dependency | Minimum Version | Purpose |
| :--- | :--- | :--- |
| `streamlit` | `>=1.28.0` | Web application framework, widgets, and state management |
| `requests` | `>=2.28.0` | HTTP client for REST API communication |
| `pandas` | `>=2.0.0` | Data manipulation, tabular rendering, and chart data formatting |

These dependencies are specified in the root `requirements.txt` of the project.

---

## 8. How to Run

### 1. Ensure Backend is Running
Before starting the Streamlit interface, start the FastAPI backend server:

```powershell
# From the project root directory
uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Launch the Streamlit App

Run the application using the Streamlit CLI:

```powershell
# From the project root directory
streamlit run app/streamlit_app.py
```

The web interface will automatically open in your default browser at:
```
http://localhost:8501
```

> [!TIP]
> If running on a remote server or container, configure Streamlit to listen on all interfaces:
> `streamlit run app/streamlit_app.py --server.port 8501 --server.address 0.0.0.0`
