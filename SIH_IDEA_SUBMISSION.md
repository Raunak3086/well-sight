# Well-Sight — SIH 2026 Idea Submission Content

> **Project Title:** Well-Sight
> **Descriptive Name:** *"AI-Powered Offset Well Intelligence for Proactive Drilling Risk Mitigation"*

---

## PROBLEM :

Drilling operations in geologically complex Indian basins (Upper Assam, Assam-Arakan, Cambay, KG Basin) face critical challenges due to fragmented institutional knowledge. Historical drilling insights — mud losses, kicks, stuck pipe incidents, formation-specific risks, and remedial actions — are buried across thousands of Well Completion Reports (WCRs), Daily Drilling Reports (DDRs), and PDF documents. Engineers spend hours manually searching historical records, relying on individual memory rather than data-driven intelligence. This leads to:

- **Delayed decisions** when approaching hazardous formations
- **Repeated drilling failures** that offset wells have already encountered and solved
- **No proactive alerting** when the bit enters depths with known historical incidents
- **No unified geospatial view** correlating nearby well experiences with the active well

Despite OIL's eRTMAC real-time monitoring system providing live telemetry, there is no platform that bridges real-time data with the collective historical wisdom of offset wells — leaving critical drilling knowledge trapped in unstructured documents.

---

## Our Idea :

**Well-Sight** is a standalone AI-powered decision-support companion to eRTMAC that gives drilling teams *institutional memory*. It automatically reads, understands, and structures historical drilling reports using AI/NLP/OCR, builds a living knowledge graph of wells, formations, and incidents, and correlates this knowledge with real-time telemetry to deliver **ahead-of-bit hazard warnings** and **evidence-backed mitigation recommendations** — before problems occur, not after.

Think of it as a *senior drilling engineer's experience* — encoded into software, available 24/7, covering every well OIL has ever drilled, and getting smarter with every new report ingested.

---

## Proposed Solution :

A full-stack AI/ML platform with 7 core capabilities:

**1. Intelligent Document Ingestion** — Automated PDF/CSV extraction using LLMs (Llama 3.1/GPT-4o) + OCR (PaddleOCR) converting unstructured WCRs and DDRs into schema-validated structured records.

**2. Neo4j Knowledge Graph** — Wells, formations, casings, events, and equipment modeled as an interconnected graph with geospatial offset relationships (Haversine distance).

**3. Interactive Geospatial Map** — Leaflet/Folium-based visualization of nearby wells within user-defined radius, color-coded by hazard severity with drilling parameter correlation.

**4. Hybrid RAG Knowledge Search** — FAISS vector search + BM25 lexical scoring + GraphRAG context expansion enabling natural-language queries over the entire drilling knowledge base with verifiable source citations.

**5. 10+ Predictive ML Models** — Real-time risk classification (RF + XGBoost ensemble), kick detection (PCA + XGBoost), lost circulation severity (5-class), anomaly detection (Isolation Forest), pressure modeling (Eaton + ML), lithology prediction (FORCE 2020), and stuck pipe risk indexing.

**6. Ahead-of-Bit Corridor Alerts** — Proactive 100m lookahead scanning that warns engineers when approaching depths/formations where offset wells experienced kicks, losses, or stuck pipe.

**7. 3-Tier Grounded Recommendations** — Transparent mitigation advisories sourced from: ① Historical DDR evidence from offset wells, ② API RP 59 / IADC engineering SOPs, ③ ML predictive guidance — each with full provenance labeling and safety guardrails preventing autonomous rig control.

**Tech Stack:** FastAPI (68 endpoints) · Next.js 15 · Neo4j · FAISS · XGBoost · Ollama/OpenAI · Docker

---

## Innovation/Uniqueness :

**1. First-of-its-kind Hybrid RAG for Drilling** — Combines dense vector search (FAISS), sparse lexical scoring (BM25), and multi-hop graph traversal (Neo4j GraphRAG) specifically tuned for subsurface engineering queries. No existing drilling platform offers this retrieval depth.

**2. Ahead-of-Bit Proactive Intelligence** — Unlike reactive monitoring tools, Well-Sight scans the 100m depth corridor *ahead* of the bit using offset well history, delivering warnings *before* the drill reaches problematic zones — a paradigm shift from "react to incidents" to "prevent incidents."
**1. Multi-Model Specialized ML Engine (10+ Domain-Tuned Models)** — Instead of relying on a single general-purpose model, Well-Sight deploys a **dedicated ML model for each drilling hazard**, each architecturally optimized for its specific prediction task:
   - **Kick Detection:** Two-stage PCA dimensionality reduction + XGBoost capturing multivariate flow/pressure covariance patterns invisible to single-sensor thresholds
   - **Lost Circulation:** 5-class severity classifier (None → Seepage → Partial → Severe → Total) trained on 16 simultaneous drilling parameters including ECD, permeability, and fracture gradient
   - **Anomaly Detection:** Unsupervised Isolation Forest with logistic sigmoid calibration detecting never-before-seen drilling dynamics (washouts, influx precursors, pack-offs) without needing labeled anomaly data
   - **Stuck Pipe Risk:** Physics-based 4-pillar engineering index (Mechanical 30% + Differential 25% + Pack-off 30% + Offset Proximity 15%) combining real-time mechanics with offset corridor history
   - **Formation Pressure:** Hybrid Eaton geomechanical equations + XGBoost regressors generating continuous pore pressure, fracture gradient, and kick/trip/fracture margin profiles
   - **Lithology Classification:** Gradient-boosted trees on 7 wireline curves + 3 crossplot ratios, calibrated against the international FORCE 2020 benchmark (12 lithology classes)
   - **Ensemble Risk & NPT Forecasting:** Random Forest + XGBoost ensemble averaging across 24 graph-derived offset features predicting overall hazard category and expected non-productive time in hours
   
   All models execute locally in **milliseconds**, include **SHAP explainability** showing exactly which parameters drive each prediction, and **auto-retrain** whenever new well data is ingested.

**2. Zero-Latency Retrieval Without LLM** — The knowledge retrieval pipeline (FAISS dense vectors + BM25 lexical scoring + Neo4j GraphRAG) is **completely LLM-free at query time**. When an engineer asks "What kicks occurred in Tipam Sandstone?", the system retrieves verifiable evidence directly from the vector index and knowledge graph in **under 100ms** — no LLM generation, no hallucination risk, no token costs, no cloud round-trip. LLM-assisted plain-language explanation is available as an *optional* toggle, but the default mode delivers raw, citable evidence excerpts at machine speed.

**3. Ahead-of-Bit Proactive Intelligence** — Unlike reactive monitoring tools, Well-Sight scans the 100m depth corridor *ahead* of the bit using offset well history, delivering warnings *before* the drill reaches problematic zones — a paradigm shift from "react to incidents" to "prevent incidents."

**4. Explainable, Evidence-Backed AI** — Every recommendation carries a transparent provenance tag (`[HISTORICAL DDR EVIDENCE]`, `[ENGINEERING SOP]`, `[ML PREDICTIVE GUIDANCE]`) with SHAP feature attributions. Engineers see *why* the system recommends an action, not just *what*.

**5. Safety-First Architecture** — Hard-coded guardrails ensure the system is strictly decision-support: prompt injection defense, autonomous command prohibition (`CLOSE_BOP_NOW:` blocked), mandatory well-control escalation protocols, and human acknowledgement requirements. The AI advises — the engineer decides.

**6. Indian Basin Calibration** — Purpose-built geological models for Upper Assam (Tipam, Barail, Kopili), Assam-Arakan (Surma, Bokabil), Cambay, and KG Basin with realistic pore pressure / fracture gradient envelopes matching OIL/ONGC operational windows.

**7. Air-Gapped / Local-First Deployment** — Runs entirely on-premise using Ollama (Llama 3.1) for ingestion and local ML models for inference — no cloud dependency. Critical for oilfield data sovereignty and SCADA-adjacent deployment where internet may be unavailable.

**8. Living Knowledge System** — Every new report ingested automatically retrains ML models, rebuilds the vector index, and expands the knowledge graph — the system continuously improves with OIL's growing operational dataset.
