# NWIS Project Comprehensive Audit & Roadmap

## 1. Executive Summary

The **Well-Sight (eRTMAC-NWIS)** project is a remarkably ambitious system with a solid architectural foundation. The codebase contains **~45 frontend files** (Next.js 15 / React 19), a **1,065-line FastAPI backend** with 25+ endpoints, **9 trained ML model files**, **192 structured well data files** (150 synthetic + 42 ingested), a **FAISS vector search index** (HNSW + BM25 + RRF reranking), a **Neo4j knowledge graph** schema, a **drilling simulator** with 7-rule alert engine, and comprehensive **document ingestion pipeline** (PDF/CSV/OCR → LLM extraction → graph → search index → ML training).

### What Works Well
- **End-to-end document ingestion pipeline** (PDF upload → parsing → LLM extraction → Neo4j graph → FAISS index → ML retrain) — fully wired
- **Location-aware risk assessment** with heuristic fallback when ML models are unavailable
- **Hybrid semantic search** (FAISS HNSW + BM25 + RRF + lexical reranker) — fully functional
- **Interactive Leaflet map** in React frontend with well markers, radius visualization, popups
- **Real-time drilling simulator** with formation-aware anomaly injection and 7-rule alert engine
- **Well correlation visualization** with depth-aligned formation columns, events, and casing
- **RAG chat interface** with verifiable FAISS excerpt proof and optional LLM explanation

### Critical Issues Found
1. **Cypher Cartesian product bug** in ML feature builder inflates event counts up to 48×
2. **Geographic coordinate inconsistency** — Dashboard/NearbyWells use Assam (27.47, 94.91); Chat/Reports/Correlation default to North Sea (52.3, 4.8)
3. **Neo4j driver connection leaks** in 4 knowledge/ML endpoints
4. **Authentication completely unenforced** — JWT exists but only `/auth/me` uses it; all 25+ operational endpoints are public
5. **XGBoost ensemble training never called** — orphaned from pipeline, trained on wrong labels
6. **OCR pipeline never exercised** — data/ocr_output/ is empty; requires external Poppler
7. **Frontend uses 2s REST polling** instead of available WebSocket for real-time data
8. **Timestamp bug** in real-time chart — Unix seconds passed to `new Date()` (expects milliseconds)
9. **Single-well detail page architecture defect** — no `GET /wells/{well_id}` endpoint; hardcodes Assam coordinates

---

## 2. Current Project Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                           │
│  ┌──────────────────────┐   ┌───────────────────────────────┐   │
│  │ Next.js 15 Dashboard │   │ Streamlit Prototype (limited) │   │
│  │ 7 Pages, 45 Files    │   │ 3 Tabs: Location/Chat/Ingest  │   │
│  │ React-Leaflet Map    │   │ Folium Map embed              │   │
│  │ Recharts             │   │                               │   │
│  └──────────────────────┘   └───────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │ HTTP/WS (port 8000)
┌─────────────────────────────────────────────────────────────────┐
│                       BACKEND (FastAPI)                          │
│  /ingest → /assess_location → /chat → /realtime/* → /wells/*   │
│  /knowledge/* → /auth/* → /predict_* → /reports/generate        │
│                                                                 │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────────┐  │
│  │Ingestion │ │LLM       │ │Search    │ │Real-time          │  │
│  │Router    │ │Extraction│ │FAISS+BM25│ │Simulator+Alerts   │  │
│  │PDF/CSV/  │ │Ollama/   │ │Embeddings│ │7 Rule Engine      │  │
│  │OCR       │ │OpenAI    │ │Reranker  │ │WS/SSE/REST        │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────────┘  │
│                                                                 │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────────┐  │
│  │ML Models │ │Graph     │ │Geo/Map   │ │Auth (JWT)         │  │
│  │RF+XGB    │ │Loader    │ │Folium    │ │Hardcoded Users    │  │
│  │Ensemble  │ │Neo4j     │ │Nearby    │ │Unenforced         │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                      DATA / STORAGE LAYER                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────────┐  │
│  │Neo4j     │ │FAISS     │ │SQLite    │ │Filesystem         │  │
│  │Graph DB  │ │Index     │ │Job Store │ │raw_uploads/       │  │
│  │Wells,    │ │HNSW +    │ │Pipeline  │ │structured/        │  │
│  │Events,   │ │BM25      │ │Status    │ │models/            │  │
│  │Formations│ │Metadata  │ │Tracking  │ │ml_features.csv    │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    EXTERNAL DEPENDENCIES                        │
│  Ollama (llama3.1 + bge-m3) │ Neo4j │ Poppler │ PaddleOCR     │
│  OpenAI (fallback) │ Google Gemini (embedding fallback)         │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Working Components

| Component | Status | Evidence |
|---|---|---|
| FastAPI server boot, CORS, health/ready endpoints | ✅ WORKING | Returns structured responses, FAISS index check |
| Document upload (`POST /ingest`) | ✅ WORKING | File validation, chunked streaming, size limits, path traversal protection |
| Pipeline status tracking (SQLite job store) | ✅ WORKING | Durable state with in-memory cache overlay |
| Background pipeline orchestration | ✅ WORKING | 6-stage pipeline with error handling per stage |
| PDF text extraction (pdfplumber) | ✅ WORKING | Digital PDFs parsed with text + tables |
| CSV ingestion with row chunking | ✅ WORKING | Statistical summary + 100-row batches |
| LLM structured extraction (OpenAI function calling) | ✅ WORKING | Real code, JSON Schema validation, multi-chunk merging |
| Neo4j graph schema (Well, Event, Formation, Casing, Equipment) | ✅ WORKING | MERGE-based duplicate prevention, spatial indexes |
| Offset edge computation (Haversine in Neo4j) | ✅ WORKING | Reciprocal `OFFSET_OF` edges with distance |
| FAISS HNSW vector search | ✅ WORKING | 1024-dim embeddings, pre-built index (1.48 MB) |
| BM25 keyword search | ✅ WORKING | Pure Python Okapi BM25, zero external deps |
| Hybrid search (RRF + lexical reranker) | ✅ WORKING | 72/28 semantic/lexical weighting |
| Location-aware risk assessment (`POST /assess_location`) | ✅ WORKING | 18-metric offset stats, ML prediction with heuristic fallback |
| RAG chat (`POST /chat`) | ✅ WORKING | Location-scoped, verifiable excerpts + optional LLM explanation |
| Random Forest risk classifier + NPT regressor | ✅ WORKING | Trained models on disk, inference functional |
| Heuristic risk scoring fallback | ✅ WORKING | Multi-factor weighted scoring when ML unavailable |
| Risk factor identification and ranking | ✅ WORKING | 9 risk factors sorted by severity |
| Drilling simulator | ✅ WORKING | 6 formations, 4 anomaly depths, connection simulation |
| Alert engine (7 rules) | ✅ WORKING | Cooldown suppression, active/history tracking, dismissal |
| WebSocket + SSE streaming (backend) | ✅ WORKING | Async generators, JSON frame streaming |
| Well correlation endpoint (Neo4j Cypher) | ✅ WORKING | Spatial query, depth-sorted formations/events/casings |
| Knowledge browse/event_types/formations endpoints | ✅ WORKING | Dynamic Cypher queries with filtering |
| JWT token creation and verification | ✅ WORKING | HS256, 24h expiry, role payload |
| PDF report generation (ReportLab) | ✅ WORKING | Assessment data → formatted PDF |
| React Leaflet map with well markers | ✅ WORKING | Interactive, risk-colored, radius circle, popups |
| Frontend API client (lib/api.ts) | ✅ WORKING | Type-safe, auth header injection, 20 functions |
| Dashboard page | ✅ WORKING | KPIs, AI insights, risk charts (calls real APIs) |
| Nearby Wells page | ✅ WORKING | Search, filter, sort, map+list split view |
| Real-time page | ✅ WORKING | Gauge cards, depth chart, alert panel |
| Chat page | ✅ WORKING | FAISS proof cards, spatial scope, LLM toggle |
| Correlation page | ✅ WORKING | Vertical formation columns, casing shoes, event markers |
| Ingest page | ✅ WORKING | Upload + 7-stage pipeline progress tracker |
| Login page | ✅ WORKING | Demo credentials, JWT storage, router push |
| Synthetic Indian well generator | ✅ WORKING | 150 wells across 4 basins with realistic data |

---

## 4. Non-Working / Partially Working Components

| Component | Status | Evidence/Problem | Root Cause | Impact | Planned Fix |
|---|---|---|---|---|---|
| **ML Feature Builder Cypher** | 🔴 BROKEN | Event counts inflated 48×–132× in `ml_features.csv`. OIL-ASSAM_ARAKAN-0043 shows 48 kicks instead of ~2 | `build_features.py:L50-55` — 3 concurrent `OPTIONAL MATCH` on offset events/formations/equipment without intermediate aggregation creates Cartesian product | All ML models trained on grossly inflated data; predictions unreliable | Fix Cypher with sub-queries or intermediate `WITH collect(DISTINCT ...)` projections |
| **XGBoost Ensemble Training** | 🔴 BROKEN | `train_ensemble()` never called by pipeline or bootstrap | `ensemble.py` orphaned from pipeline; `bootstrap.py:L115` and `api/main.py:L160` only call `train_risk_model()` | `/predict_ensemble` endpoint may work with stale models but event sub-models trained on wrong labels | Wire `train_ensemble` into pipeline after `train_risk_model` |
| **OCR Extraction Pipeline** | 🔴 BROKEN | `data/ocr_output/` is empty; zero files have `source: "ocr"` | Requires external Poppler system binary not bundled; PaddleOCR needs 100MB model download; never tested | Scanned PDF documents cannot be processed | Install Poppler, test OCR pathway end-to-end |
| **Neo4j Driver Connection Leaks** | 🟡 PARTIALLY WORKING | `/knowledge/browse`, `/knowledge/event_types`, `/knowledge/formations`, `ml/build_features.py` never call `driver.close()` | Missing `finally: driver.close()` in 4 locations | Memory/socket leak under sustained load | Add `driver.close()` in finally blocks |
| **Authentication Enforcement** | 🟡 PARTIALLY WORKING | JWT exists but only `/auth/me` is protected; all 25+ operational endpoints are public | `require_role` imported but never applied as dependency | No access control; anyone can ingest/delete/control simulator | Apply `Depends(get_current_user)` to protected routes |
| **Geographic Coordinate Defaults** | 🟡 PARTIALLY WORKING | Dashboard/NearbyWells: Assam (27.47, 94.91); Chat/Correlation/Reports: North Sea (52.3, 4.8) | Inconsistent hardcoded defaults across pages | Pages return empty data with defaults; user must manually fix coordinates | Standardize all defaults to Assam basin |
| **Well Detail Page Architecture** | 🟡 PARTIALLY WORKING | No `GET /wells/{well_id}` endpoint; page fetches entire correlation for hardcoded Assam and searches client-side | Missing dedicated endpoint | Wells outside 50km Assam radius show "not found" error | Add `GET /wells/{well_id}` backend endpoint |
| **Real-time Frontend Transport** | 🟡 PARTIALLY WORKING | Uses 2s REST polling instead of available WebSocket | `realtime/page.tsx` ignores `createRealtimeWebSocket` helper in `lib/api.ts` | Higher latency, unnecessary HTTP overhead | Switch to WebSocket streaming |
| **Real-time Timestamp Display** | 🟡 PARTIALLY WORKING | Chart tooltips show Jan 1970 dates | `realtime/page.tsx:L99` passes Unix seconds to `new Date()` which expects milliseconds | Chart X-axis labels unreadable | Multiply timestamp by 1000 |
| **Dashboard Active Alerts Bug** | 🟡 PARTIALLY WORKING | "Active Alerts" card renders `alertHistory` instead of `activeAlerts` | `dashboard/page.tsx:L154` uses wrong state variable | Dismissed alerts appear as active | Use `activeAlerts` instead of `alertHistory` |
| **Ingest Page "Recent Uploads"** | 🟠 MOCKED | Hardcoded list: `WL-442_End_of_Well.pdf`, etc. | No backend endpoint for listing ingestion history | Users see fake upload history | Add `GET /ingestion/history` endpoint and connect |
| **Reports Page Metrics** | 🟠 MOCKED | Hardcoded: "12 Historical Wells", "4 Hazards", "87% Confidence" | Static JSX values instead of API data | Misleading statistics displayed | Compute from assessment API response |
| **Reports Page "Recent Reports"** | 🟠 MOCKED | Fake "Zechstein Pre-Drill Risk Assessment" entries with no download action | Static map with no click handler | Users cannot access previous reports | Add report history storage and retrieval |
| **Topbar Search** | 🟠 PLACEHOLDER | Input has no `onChange` or form handler | Decorative HTML element | Non-functional global search | Wire to `/chat` or `/knowledge/browse` |
| **Topbar Notification Bell** | 🟠 PLACEHOLDER | Button with no `onClick` handler | Decorative UI element | Cannot view alert notifications | Add alerts dropdown panel |
| **Topbar User Profile** | 🟠 PLACEHOLDER | Hardcoded "Drilling Engineer / OIL India" | Never calls `/auth/me`; no logout | Wrong identity displayed; no session management | Fetch user from JWT; add logout |
| **Alert Dismiss UI** | 🟠 PLACEHOLDER | `AlertCard` defines `onDismiss` prop but no page passes it | Never wired to `dismissAlert()` API function | Cannot dismiss alerts from UI | Pass dismiss callback in RealTime/Dashboard pages |
| **Frontend Route Protection** | 🔴 NOT IMPLEMENTED | No middleware or layout guard checking auth token | No client-side auth check exists | All routes accessible without login | Add Next.js middleware or layout auth guard |
| **Large CSV LLM Extraction** | 🔴 BROKEN | 47MB Norway CSV raw JSON has no corresponding `_structured.json` | LLM chunking cannot handle 47MB payload | Large CSV uploads fail silently during extraction | Add size-based summarization or streaming chunking |
| **Embedding Dimension Mismatch** | 🟡 PARTIALLY WORKING | Ollama bge-m3 produces 1024-dim; Gemini fallback produces 768-dim | No dimension validation on fallback switch | FAISS search fails if built with one model and queried with other | Validate dimension on fallback or standardize |
| **Neo4j Password Mismatch** | 🟡 PARTIALLY WORKING | `.env` has `password123`; README/`.env.example` has `password` | Config drift between files | Fresh setup following README fails auth | Synchronize across all config files |
| **Unused Frontend Code** | 🔵 UNUSED | `Modal.tsx`, `DataTable.tsx` never imported; 5 API functions + 4 utils never called | Dead code from development | Maintenance overhead | Remove or integrate |
| **`update.py`** | 🔵 UNUSED | Contains only `pass` statement | Dead placeholder file | No impact | Remove |

---

## 5. Root-Cause Analysis

### Category 1: Data Pipeline Correctness
**The Cypher Cartesian product bug** is the single most impactful defect. The ML feature query in [`build_features.py:L50-64`](file:///e:/github/well-sight/ml/build_features.py#L50-L64) simultaneously matches offset events, formations, and equipment without intermediate aggregation. For an offset well with 4 formations, 6 equipment items, and 2 events, each event is counted 4×6=24 times. This inflates `num_offset_kicks`, `total_offset_npt`, and all derived features, making ML models unreliable.

### Category 2: Integration Gaps
The **XGBoost ensemble** was implemented but never connected to the bootstrap/pipeline training flow. The event-specific sub-models (`xgb_kick_model`, `xgb_loss_model`, `xgb_stuck_model`) fall back to training on offset-well presence flags rather than target-well incident labels, making their predictions semantically incorrect.

### Category 3: Frontend-Backend Misalignment
Multiple frontend pages hardcode **North Sea coordinates** (52.3, 4.8) while the backend data is centered on **Assam, India** (27.47, 94.91). The well detail page lacks a dedicated backend endpoint and resorts to fetching all correlation data for a hardcoded area.

### Category 4: Security Architecture
JWT auth was implemented but **never enforced** on operational endpoints. The `require_role` dependency is imported but never used. Frontend has no route protection middleware.

### Category 5: External Dependency Fragility
The system requires **4 external services** (Neo4j, Ollama, Poppler, PaddleOCR) but gracefully degrades only for Neo4j in the geo module. Cloud API keys are placeholder values. OCR pathway is completely untested.

---

## 6. Repair Plan — DO NOT IMPLEMENT

> [!IMPORTANT]
> The following is a diagnosis and plan only. No code changes should be made at this stage.

### P0 — Critical (System Cannot Function Correctly)

| # | Fix | Location | Dependencies | Approach |
|---|---|---|---|---|
| 1 | **Fix Cypher Cartesian product in feature builder** | `ml/build_features.py:L50-64` | None | Restructure query: use sub-queries or `WITH collect(DISTINCT ...)` for each entity type before joining |
| 2 | **Retrain ML models with corrected features** | `data/ml_features.csv`, `data/models/` | Fix #1 | Rebuild feature table, retrain RF + XGBoost |
| 3 | **Fix Neo4j driver connection leaks** | `api/main.py:L918,969,993`, `ml/build_features.py:L28` | None | Add `finally: driver.close()` to all Neo4j query blocks |
| 4 | **Standardize coordinate defaults** | Frontend pages: chat, correlation, reports, well detail | None | Use Assam defaults (27.4728, 94.912) everywhere |

### P1 — High (Major Functionality Unusable)

| # | Fix | Location | Approach |
|---|---|---|---|
| 5 | **Add `GET /wells/{well_id}` endpoint** | `api/main.py` | Query Neo4j for single well by ID with events/formations/casings |
| 6 | **Wire XGBoost training into pipeline** | `api/main.py:L157-164`, `bootstrap.py:L112-121` | Call `train_ensemble()` after `train_risk_model()` |
| 7 | **Fix real-time timestamp bug** | `frontend/src/app/(app)/realtime/page.tsx:L99,103` | Multiply timestamp by 1000 for JavaScript Date |
| 8 | **Fix Dashboard active alerts bug** | `frontend/src/app/(app)/dashboard/page.tsx:L154` | Render `activeAlerts` instead of `alertHistory` |
| 9 | **Switch real-time to WebSocket** | `frontend/src/app/(app)/realtime/page.tsx` | Replace `setInterval` polling with `createRealtimeWebSocket` |
| 10 | **Fix correlation page coordinate reading** | `frontend/src/app/(app)/correlation/page.tsx` | Read `useSearchParams()` for lat/lon/radius from URL |
| 11 | **Synchronize Neo4j password config** | `.env`, `.env.example`, `README.md` | Use consistent password across all files |

### P2 — Medium (Feature Works Partially)

| # | Fix | Location | Approach |
|---|---|---|---|
| 12 | **Enforce auth on operational endpoints** | `api/main.py` all routes | Add `Depends(get_current_user)` to sensitive endpoints |
| 13 | **Add frontend route protection** | `frontend/src/app/(app)/layout.tsx` | Check localStorage token, redirect to `/login` if missing |
| 14 | **Replace mocked "Recent Uploads" list** | `frontend/src/app/(app)/ingest/page.tsx:L170` | Add `GET /ingestion/history` endpoint, fetch real data |
| 15 | **Replace mocked Reports metrics** | `frontend/src/app/(app)/reports/page.tsx:L75-77` | Compute from last assessment API response |
| 16 | **Wire alert dismiss in UI** | `realtime/page.tsx`, `dashboard/page.tsx` | Pass `onDismiss` callback to `AlertCard` |
| 17 | **Wire Topbar profile to auth** | `Topbar.tsx` | Fetch `/auth/me`, display real user, add logout |
| 18 | **Fix embedding dimension mismatch** | `search/embed.py` | Validate dimensions match index on fallback |

### P3 — Low (Polish/Optimization)

| # | Fix | Location | Approach |
|---|---|---|---|
| 19 | Wire Topbar search input | `Topbar.tsx` | Navigate to `/chat?query=...` on enter |
| 20 | Wire notification bell | `Topbar.tsx` | Open alerts dropdown/drawer |
| 21 | Remove dead code | `Modal.tsx`, `DataTable.tsx`, `update.py`, unused utils | Delete or integrate |
| 22 | Fix `map_html` redundancy | `api/main.py:L249,277,344` | Stop writing static `data/map.html` on every request |
| 23 | Add Topbar logout button | `Topbar.tsx` | Clear localStorage token, redirect to `/login` |
| 24 | Fix Synthetic data missing `lessons_learned_text` | `generate_synthetic_indian_wells.py` | Add field to generator for better RAG coverage |

### Recommended Repair Order
1. Fix Cypher Cartesian product bug → Retrain models (P0)
2. Fix Neo4j driver leaks (P0)
3. Standardize coordinates (P0)
4. Fix timestamp bug + active alerts bug (P1)
5. Add `GET /wells/{well_id}` endpoint (P1)
6. Wire WebSocket for real-time (P1)
7. Fix correlation page URL params (P1)
8. Wire XGBoost into pipeline (P1)
9. Enforce auth (P2)
10. Replace mocked data (P2)
11. UI polish (P3)

---

## 7. Current vs Required NWIS Feature Gap

| Required NWIS Feature | Implemented? | Current Quality | Missing Parts | Priority |
|---|---|---|---|---|
| Display nearby wells on geospatial map | ✅ Yes | HIGH | Trajectory visualization, formation markers on map | Core MVP |
| Historical drilling experience access | ✅ Yes | MEDIUM | Missing `lessons_learned_text` in synthetic data; knowledge browse not wired to frontend page | Core MVP |
| Drilling parameter correlation | 🟡 Partial | LOW | Only offset event stats; no ROP/WOB/RPM/torque charts by depth vs offset wells | Core MVP |
| Proactive alerts near historical hazard depths | ✅ Yes | MEDIUM | Only works during simulation; not integrated with real drilling data | Core MVP |
| AI/NLP/OCR document extraction | ✅ Yes | MEDIUM | OCR untested; LLM extraction real but only tested with small PDFs; large CSVs fail | Core MVP |
| Searchable knowledge repository | ✅ Yes | HIGH | Backend fully functional; frontend missing dedicated Knowledge page | Core MVP |
| Formation correlation across wells by depth | ✅ Yes | HIGH | Beautiful visualization implemented; needs default coordinate fix | Core MVP |
| Risk prediction (mud losses, stuck pipe, kicks) | ✅ Yes | LOW | ML models trained on inflated data; XGBoost orphaned | Core MVP |
| Real-time alerts and recommendations | ✅ Yes | MEDIUM | Simulated data only; rule-based; recommendations basic | Advanced |
| User-friendly dashboard | ✅ Yes | HIGH | Polished UI; some mocked metrics need fixing | Core MVP |
| Reservoir/geological data correlation | 🟡 Partial | MEDIUM | Formations stored; pore pressure/fracture gradient in data; no dedicated pressure profile visualization | Advanced |
| Predictive analytics (overpressure, torque spikes, cementing) | 🟡 Partial | LOW | Only kick/loss/stuck ML models; no overpressure or cementing models | Advanced |
| eRTMAC real-time data integration | ❌ No | N/A | Simulator only; no WITSML/OPC-UA connector | Future |
| Well trajectory/survey visualization | ❌ No | N/A | Trajectory stored as text; no 3D or 2D trajectory plot | Future |
| Fishing operations tracking | ❌ No | N/A | Not in schema or data | Future |
| DDR/WCR structured timeline view | ❌ No | N/A | No daily operations timeline; events lack dates | Advanced |

---

## 8. Features Still Left to Implement

### A. Core MVP Features (Must Have for Demo)

| Feature | Status | Priority | Key Requirement |
|---|---|---|---|
| Fix ML pipeline (Cartesian product + retrain) | BROKEN → FIX | P0 | Correct risk predictions |
| Knowledge Repository page in frontend | NOT IMPLEMENTED | P1 | Browsable event/formation/well repository |
| Drilling parameter comparison charts | NOT IMPLEMENTED | P1 | ROP/WOB/RPM vs depth across offset wells |
| Single well detail endpoint | NOT IMPLEMENTED | P1 | `GET /wells/{well_id}` |
| Dedicated Knowledge page in Next.js | NOT IMPLEMENTED | P1 | Browse events, filter by formation/type/well |

### B. Advanced Features (Significant Intelligence)

| Feature | Status | Priority |
|---|---|---|
| DDR/WCR daily timeline view | NOT IMPLEMENTED | P2 |
| Pressure profile visualization | NOT IMPLEMENTED | P2 |
| Event-specific ML models (corrected) | BROKEN → FIX | P2 |
| Enhanced recommendation engine with evidence tracking | PARTIALLY WORKING | P2 |
| Lessons learned extraction and search | PARTIALLY WORKING | P2 |
| Formation-specific risk scoring | NOT IMPLEMENTED | P2 |

### C. Future / Production Features

| Feature | Status | Priority |
|---|---|---|
| eRTMAC/WITSML live data connector | NOT IMPLEMENTED | P3 |
| Well trajectory 3D visualization | NOT IMPLEMENTED | P3 |
| User management system | NOT IMPLEMENTED | P3 |
| Audit logging | NOT IMPLEMENTED | P3 |
| Multi-tenant deployment | NOT IMPLEMENTED | P3 |
| Mobile responsive optimization | PARTIAL | P3 |

---

## 9. Detailed Implementation Plan for Remaining Features

### 9.1 Knowledge Repository Frontend Page

1. **Objective:** Provide a searchable, filterable interface for browsing historical drilling events, formations, and lessons learned
2. **User workflow:** User selects event type / formation / well ID filters → sees paginated results with NPT, depth, mitigation, severity
3. **Frontend:** New `/knowledge` page with `FilterBar`, `DataTable`, `EventTimeline`; sidebar navigation link added
4. **Backend APIs:** Already exist: `GET /knowledge/browse`, `GET /knowledge/event_types`, `GET /knowledge/formations`
5. **Database:** No changes needed (Neo4j schema already supports)
6. **Data:** 150+ synthetic wells with events already in graph
7. **AI/ML:** None required
8. **Dependencies:** Fix Neo4j driver leaks first
9. **Testing:** Verify filters produce correct subsets; empty state handling

### 9.2 Drilling Parameter Comparison Charts

1. **Objective:** Show ROP, WOB, RPM, Torque, SPP depth profiles across offset wells
2. **User workflow:** Select active well location → see multi-well parameter overlay charts aligned by depth
3. **Frontend:** New chart components using Recharts with depth-inverted Y-axis; add tab to Correlation or NearbyWells page
4. **Backend APIs:** New `GET /wells/parameters?lat=&lon=&radius_km=` returning per-well drilling parameter arrays
5. **Database:** Need drilling parameter data per depth interval (currently only events stored, not continuous parameters)
6. **Data:** Synthetic wells don't include parameter logs; would need to generate synthetic depth-vs-parameter data or use real DDR data
7. **Dependencies:** Requires enhanced schema with depth-indexed drilling parameters

### 9.3 Pressure Profile Visualization

1. **Objective:** Display pore pressure and fracture gradient depth profiles
2. **User workflow:** View pressure window plot for offset wells to plan mud weight
3. **Frontend:** D3 or Recharts pressure plot with shaded regions
4. **Backend:** `pore_pressure_ppg` and `fracture_gradient_ppg` already in well schema (single values); need depth-indexed pressure profiles
5. **Data:** Current schema stores single well-level values; need formation-level pressure data
6. **Dependencies:** Enhanced schema, synthetic data augmentation

### 9.4 Evidence-Based Recommendation Engine

1. **Objective:** Generate recommendations traceable to specific historical incidents
2. **User workflow:** View "At 2400m in Tipam Sandstone, 3 offset wells experienced stuck pipe. Mitigation: increase mud weight to 12.5 ppg (used by Well-007)"
3. **Frontend:** Recommendation cards in Dashboard and NearbyWells pages with source well citations
4. **Backend:** New `GET /recommendations?lat=&lon=&depth=&formation=` combining RAG search + offset event lookup + severity ranking
5. **Database:** Link recommendations to specific events via Neo4j traversals
6. **AI/ML:** RAG retrieval + template-based recommendation generation with LLM fallback
7. **Dependencies:** Lessons learned text in synthetic data; corrected offset stats

---

## 10. Ideal NWIS End-to-End Architecture

```
Historical Documents (PDFs, CSVs, DDRs, WCRs)
        ↓
Document Processing (ingestion/router.py) ✅ WORKING
        ↓
OCR / NLP (PaddleOCR / pdfplumber) 🟡 OCR UNTESTED
        ↓
LLM Structured Extraction (extraction/llm_extract.py) ✅ WORKING
        ↓
Structured Well Data (data/structured/*.json) ✅ WORKING (192 files)
        ↓
Knowledge Graph (Neo4j: Well, Event, Formation, Casing) ✅ WORKING
        ↓
Embeddings / Search / RAG (FAISS HNSW + BM25 + RRF) ✅ WORKING
        ↓
Historical Intelligence (chat, knowledge browse) ✅ WORKING
        ↓
Current Well + eRTMAC Data ❌ SIMULATED ONLY
        ↓
Feature Engineering (ml/build_features.py) 🔴 CARTESIAN PRODUCT BUG
        ↓
Risk Detection / Prediction (ml/train_rf.py, ensemble.py) 🟡 MODELS ON BAD DATA
        ↓
Historical Comparison (geo/map_view.py: offset stats) ✅ WORKING
        ↓
Alert + Recommendation (realtime/alert_engine.py) ✅ WORKING (simulated)
        ↓
NWIS Dashboard (frontend/ — Next.js) ✅ WORKING
```

---

## 11. Architecture Gap

| Pipeline Link | Status | Detail |
|---|---|---|
| Document Upload → File Storage | ✅ Complete | Chunked streaming, size limits |
| File Storage → Document Parsing | ✅ Complete | PDF/CSV routing with text density check |
| Document Parsing → OCR | 🔴 Broken | Poppler not installed; never tested |
| Document Parsing → LLM Extraction | ✅ Complete | Function calling with schema validation |
| LLM Extraction → Structured JSON | ✅ Complete | Dedup, merge, lessons learned |
| Structured JSON → Neo4j Graph | ✅ Complete | MERGE-based loading with indexes |
| Neo4j → Offset Edges | ✅ Complete | Bidirectional OFFSET_OF edges |
| Structured JSON → FAISS Index | ✅ Complete | Event descriptions + lessons learned |
| Neo4j → ML Feature Table | 🔴 Broken | Cartesian product inflates counts |
| ML Feature Table → Model Training | 🟡 Partial | RF trains; XGBoost orphaned |
| Model → Risk Prediction | 🟡 Partial | Works but unreliable due to bad training data |
| Neo4j → Nearby Well Discovery | ✅ Complete | Spatial Cypher queries |
| Nearby Wells → Offset Statistics | ✅ Complete | 18-metric computation |
| Offset Stats → Risk Assessment | ✅ Complete | ML + heuristic fallback |
| Assessment → Frontend Dashboard | ✅ Complete | KPIs, charts, AI insights |
| FAISS → RAG Chat | ✅ Complete | Hybrid search, verifiable excerpts |
| Simulator → Alert Engine | ✅ Complete | 7 rules, cooldown, WebSocket |
| Alert Engine → Frontend | 🟡 Partial | Polling instead of WebSocket |
| eRTMAC → NWIS | ❌ Missing | No WITSML connector |
| Assessment → Recommendations | 🟡 Partial | Risk factors listed; no evidence-linked recommendations |

---

## 12. Prioritized Development Roadmap

### Phase 1 — Stabilize Existing System (Week 1)
**Goal:** Fix all broken components so the existing demo works correctly.

| Task | Priority | Dependencies | Testing |
|---|---|---|---|
| Fix Cypher Cartesian product in `build_features.py` | P0 | None | Verify `ml_features.csv` values match manual count |
| Add `driver.close()` to 4 Neo4j endpoints | P0 | None | Load test knowledge endpoints |
| Retrain all ML models with corrected features | P0 | Cypher fix | Compare predictions before/after |
| Standardize coordinate defaults to Assam | P0 | None | All pages show data on first load |
| Fix real-time timestamp (×1000) | P1 | None | Chart shows correct timestamps |
| Fix Dashboard active alerts rendering | P1 | None | Active alerts show non-dismissed only |
| Sync Neo4j password across configs | P1 | None | Fresh setup works from README |
| Wire XGBoost ensemble into pipeline | P1 | Cypher fix | `/predict_ensemble` returns valid data |

**Expected Output:** All existing features work correctly with accurate data.
**Risk:** Neo4j must be running for feature rebuild and retrain.

---

### Phase 2 — Complete Core NWIS MVP (Week 2)
**Goal:** Fill the most visible gaps for a working demo.

| Task | Priority | Dependencies | Testing |
|---|---|---|---|
| Add `GET /wells/{well_id}` backend endpoint | P1 | None | Well detail page works for any well |
| Fix well detail page to use new endpoint | P1 | API endpoint | Navigate from any nearby well |
| Fix Correlation page URL param reading | P1 | None | Cross-page navigation works |
| Switch real-time to WebSocket | P1 | None | Smooth streaming, lower latency |
| Add Knowledge Repository page (frontend) | P1 | None | Browse events with filters |
| Wire `getEventTypes`, `getFormations` APIs | P1 | None | Filter dropdowns populated from backend |
| Wire alert dismiss in UI | P2 | None | Dismiss alerts from dashboard/realtime |
| Replace mocked ingest "Recent Uploads" | P2 | Add `GET /ingestion/history` | Real upload history displayed |
| Replace mocked Reports metrics | P2 | None | Metrics from assessment response |

**Expected Output:** Complete, non-mocked MVP demonstrating all core NWIS capabilities.

---

### Phase 3 — Add Historical Intelligence (Weeks 3-4)
**Goal:** Enhance document processing and knowledge extraction.

| Task | Dependencies | Testing |
|---|---|---|
| Fix OCR pipeline (install Poppler, test PaddleOCR) | System dependency | Process scanned PDF successfully |
| Add `lessons_learned_text` to synthetic well generator | None | RAG returns richer context |
| Handle large CSV extraction gracefully | None | Norway CSV processes without crash |
| Add document provenance tracking | None | Source pages shown in RAG results |
| Add event mitigation extraction | LLM schema update | Mitigations searchable in knowledge repo |
| Add formation-specific event aggregation | None | "Show all events in Tipam Sandstone" works |

---

### Phase 4 — Add Geological & Well Correlation (Weeks 4-5)

| Task | Dependencies | Testing |
|---|---|---|
| Add drilling parameter depth profiles (synthetic) | Schema enhancement | Multi-well ROP/WOB/RPM comparison charts |
| Add pressure profile visualization | Depth-indexed pressure data | Pore pressure/fracture gradient window plot |
| Add formation risk scoring by depth | Corrected ML features | Formation-level risk heatmap |
| Enhanced well comparison view | Parameter profiles | Side-by-side operational comparison |

---

### Phase 5 — Add Predictive Intelligence (Weeks 5-7)

| Task | Dependencies | Testing |
|---|---|---|
| Train corrected event-specific XGBoost models | Corrected features, proper labels | Per-event risk probabilities |
| Add depth-aware risk prediction | Feature engineering + formation depth | Risk changes as drilling deepens |
| Add anomaly detection for drilling parameters | Simulated or real parameter data | Detect abnormal ROP/torque patterns |
| Add evidence-based recommendation engine | RAG + offset events + mitigation data | Traceable recommendations with citations |

---

### Phase 6 — Add Real-Time Intelligence (Weeks 7-8)

| Task | Dependencies | Testing |
|---|---|---|
| Design eRTMAC data ingestion connector (conceptual) | eRTMAC API spec | Document data format and protocol |
| Enhance alert engine with ML-based scoring | Trained models | Reduce false alerts |
| Add historical comparison during real-time drilling | Offset stats + current depth | "3 nearby wells had issues at this depth" |
| Add proactive recommendation during drilling | Recommendation engine | Actionable suggestions with evidence |

---

### Phase 7 — Production Readiness (Weeks 8-10)

| Task | Dependencies |
|---|---|
| Enforce authentication on all endpoints | Auth middleware |
| Add frontend route protection | Next.js middleware |
| Implement proper user management | Database migration |
| Add audit logging | Backend middleware |
| Add rate limiting | FastAPI middleware |
| Container deployment (Docker Compose) | All components |
| Add monitoring and health dashboards | Ops infrastructure |
| Security hardening (CORS, CSP, secrets management) | Infrastructure |

---

## 13. MVP Scope

The minimum viable NWIS demo should demonstrate these end-to-end flows:

1. **Document Ingestion:** Upload a PDF well report → watch pipeline progress → data appears in knowledge graph
2. **Nearby Well Discovery:** Enter coordinates → see offset wells on interactive map → view risk assessment
3. **Well Correlation:** Compare formation columns, events, and casing programs across offset wells by depth
4. **Knowledge Search:** Ask "What problems occurred in Tipam Sandstone?" → get verifiable excerpts from historical reports
5. **Risk Prediction:** See ML-based risk score with contributing factors and confidence
6. **Real-Time Monitoring:** Start drilling simulation → watch live gauges → receive proactive alerts near historical hazard depths
7. **Report Generation:** Generate downloadable PDF risk assessment report

---

## 14. Advanced / Future Scope

### Advanced (Post-MVP)
- Drilling parameter depth profile comparison across wells
- Evidence-linked recommendation engine with mitigation history
- Formation-specific risk scoring with depth heatmaps
- Pressure profile window visualization
- Event-specific ML models (kick/loss/stuck probability)
- DDR/WCR daily operations timeline
- Enhanced OCR for scanned historical documents

### Future (Production)
- Live eRTMAC/WITSML data connector
- Well trajectory 3D visualization
- Multi-tenant deployment with RBAC
- Anomaly detection on streaming data
- Model monitoring and retraining pipeline
- Data quality dashboards
- Mobile-responsive field app

---

## 15. Final Recommended Implementation Order

### Fix First
1. Fix Cypher Cartesian product bug in `ml/build_features.py`
2. Add `driver.close()` to 4 Neo4j endpoints
3. Retrain all ML models with corrected data
4. Standardize coordinate defaults to Assam across all frontend pages
5. Fix real-time timestamp bug (×1000)
6. Fix Dashboard active alerts state variable
7. Sync Neo4j password across config files
8. Wire XGBoost ensemble training into pipeline
9. Add `GET /wells/{well_id}` backend endpoint
10. Fix well detail page to use new endpoint
11. Switch real-time frontend to WebSocket
12. Fix correlation page URL parameter reading

### Then Implement
1. Knowledge Repository page (frontend)
2. Replace all mocked data (ingest history, reports metrics, recent reports)
3. Wire alert dismiss in UI
4. Wire Topbar to auth/profile/notifications
5. Add frontend route protection
6. Enforce auth on backend endpoints
7. Fix OCR pipeline (install Poppler)
8. Add `lessons_learned_text` to synthetic data
9. Handle large CSV extraction
10. Add drilling parameter depth profiles
11. Add evidence-based recommendation engine
12. Add formation-specific risk scoring

### Final Demo Should Show
1. ✅ **Login** → Authenticated access to NWIS dashboard
2. ✅ **Dashboard** → Real-time KPIs, risk score, AI insights, offset statistics, alert feed
3. ✅ **Nearby Wells Map** → Interactive Leaflet map with well markers, risk colors, configurable radius
4. ✅ **Risk Assessment** → ML-predicted risk with contributing factors, heuristic fallback
5. ✅ **Well Correlation** → Side-by-side formation columns with events and casing by depth
6. ✅ **Knowledge Search** → "What stuck pipe events occurred near 2500m?" → verifiable FAISS excerpts
7. ✅ **RAG Chat** → LLM-explained answers with source citations from historical reports
8. ✅ **Document Ingestion** → Upload PDF → pipeline progress → data appears in system
9. ✅ **Real-Time Monitoring** → Live drilling gauges with depth chart and alert feed
10. ✅ **Proactive Alerts** → "Approaching kick depth from offset well Jorajan-8 at 1945m"
11. ✅ **Report Generation** → Download PDF risk assessment report
12. ✅ **Historical Intelligence** → Browse events by type, formation, well, with mitigation details
