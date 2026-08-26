# eRTMAC-NWIS — Nearby Wells Intelligence System

## Overview
NWIS is a Nearby Wells Intelligence System designed for drilling engineers to easily access and analyze historical well data from scattered PDFs (reports, logs, etc.). It turns unstructured documents into a queryable knowledge base, a structured knowledge graph, and a geospatial view with predictive capabilities for risk assessment.

## Key Features
- **Knowledge Base (RAG):** Semantic search and chat over well history and lessons learned.
- **Knowledge Graph:** Neo4j-based graph of wells, formations, events, and equipment.
- **Geospatial View:** Offset wells around any proposed drilling location on a map.
- **Risk Prediction:** Predictive modeling for risks like non-productive time (NPT) and stuck pipe.

## Tech Stack
- **Ingestion:** pdfplumber, PaddleOCR
- **Structuring:** LLMs with JSON Schema
- **Graph:** Neo4j
- **Search:** sentence-transformers, FAISS
- **Geospatial:** Folium
- **ML:** scikit-learn
- **API:** FastAPI
- **Frontend:** Streamlit

## Setup Instructions
1. Install dependencies: `pip install -r requirements.txt`
2. Run the API: `uvicorn api.main:app --reload`
3. Run the Streamlit app: `streamlit run app/streamlit_app.py`
