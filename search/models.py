"""Pydantic data models for hybrid retrieval, GraphRAG, and DDR ingestion validation."""

from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field


class SourceCitation(BaseModel):
    document_name: str
    page_number: Optional[int] = None
    section: Optional[str] = "General"
    source_excerpt: str = ""
    bbox: Optional[Dict[str, float]] = None


class EvidenceItem(BaseModel):
    evidence_id: str
    well_id: str
    well_name: str
    event_type: str
    formation: Optional[str] = None
    depth_m: Optional[float] = None
    event_summary: str
    remedial_action: Optional[str] = None
    lessons_learned: Optional[str] = None
    source_document: str
    source_page: Optional[int] = None
    similarity_score: float
    bm25_score: float
    rerank_score: float
    confidence: float = 1.0
    parameters: Optional[Dict[str, Any]] = None
    graph_context: Optional[Dict[str, Any]] = None
    citation: SourceCitation


class RAGSearchRequest(BaseModel):
    query: str
    well_id: Optional[str] = None
    field: Optional[str] = None
    basin: Optional[str] = None
    formation: Optional[str] = None
    event_type: Optional[str] = None
    depth_from_m: Optional[float] = None
    depth_to_m: Optional[float] = None
    severity: Optional[str] = None
    document_type: Optional[str] = None
    top_k: int = 10
    include_graph_expansion: bool = True
    alpha: float = 0.6  # dense vs lexical weight


class RAGSearchResponse(BaseModel):
    query: str
    applied_filters: Dict[str, Any]
    results: List[EvidenceItem]
    graph_context: Dict[str, Any]
    citations: List[SourceCitation]
    retrieval_metadata: Dict[str, Any]


class IngestValidateResponse(BaseModel):
    document_metadata: Dict[str, Any]
    detected_wells: List[str]
    detected_formations: List[str]
    detected_depths: Dict[str, Optional[float]]
    detected_event_types: List[str]
    extracted_events: List[Dict[str, Any]]
    confidence_scores: Dict[str, float]
    validation_warnings: List[str]
    is_valid: bool
