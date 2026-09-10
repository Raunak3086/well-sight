"""Hybrid Retrieval Engine: Dense Vector (FAISS) + Lexical (BM25) + Strict Metadata Filtering + GraphRAG.

Combines semantic similarity and keyword retrieval with strict pre-retrieval metadata constraints.
Enriches top results with Neo4j graph context and traceable source citations.
"""

import os
import glob
import json
import time
import logging
from typing import Dict, List, Optional, Any, Tuple

from .faiss_index import FAISSIndex
from .bm25 import BM25Index, tokenize
from .rerank import LexicalSemanticReranker
from .models import (
    RAGSearchRequest,
    RAGSearchResponse,
    EvidenceItem,
    SourceCitation,
)
from graph.graph_rag import expand_event_graph_context

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class HybridRetriever:
    """Orchestrates metadata filtering, FAISS dense search, BM25 scoring, reranking, and GraphRAG."""

    def __init__(self, faiss_index: Optional[FAISSIndex] = None):
        self.faiss_index = faiss_index or FAISSIndex()
        if not self.faiss_index.metadata:
            self.faiss_index.load()
        self.reranker = LexicalSemanticReranker()
        self.extra_corpus: List[Dict[str, Any]] = []
        self._load_extra_fixtures()

    def _load_extra_fixtures(self):
        """Loads DDR fixtures from data/fixtures/ddr_sample/ so they are immediately searchable."""
        ddr_dir = os.path.join(BASE_DIR, "data", "fixtures", "ddr_sample")
        if not os.path.exists(ddr_dir):
            return

        for fpath in glob.glob(os.path.join(ddr_dir, "*.json")):
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    data = json.load(f)
                well_id = data.get("well_id", "UNKNOWN")
                well_name = data.get("well_name", well_id)
                field = data.get("field_name", "")
                basin = data.get("basin", "")
                doc_file = data.get("source_filename") or os.path.basename(fpath)

                for ev in data.get("drilling_events", []):
                    desc = ev.get("description", "")
                    etype = ev.get("event_type", "other")
                    page = ev.get("source_page", 1)
                    meta = {
                        "evidence_id": ev.get("event_id") or f"EV-{well_id}-{etype}",
                        "well_id": well_id,
                        "well_name": well_name,
                        "text": desc,
                        "source_type": f"event_{etype}",
                        "event_type": etype,
                        "source_file": ev.get("source_document") or doc_file,
                        "source_page": page,
                        "source_pages": [page],
                        "source_label": f"{well_name} — {ev.get('source_document') or doc_file}, page {page}",
                        "formation": ev.get("formation"),
                        "depth_m": ev.get("depth_m"),
                        "severity": ev.get("severity", "moderate"),
                        "field": field,
                        "basin": basin,
                        "remedial_action": ev.get("remedial_action", ""),
                        "lessons_learned": ev.get("lessons_learned", ""),
                        "parameters": ev.get("parameters") or {},
                        "confidence": ev.get("confidence", 1.0),
                    }
                    self.extra_corpus.append(meta)
            except Exception as exc:
                logger.debug(f"Could not load DDR fixture {fpath}: {exc}")

    def get_all_metadata(self) -> List[Dict[str, Any]]:
        """Combines loaded FAISS metadata with extra DDR fixture corpus."""
        combined = list(self.faiss_index.metadata)
        seen_ids = {m.get("evidence_id") for m in combined if m.get("evidence_id")}
        for item in self.extra_corpus:
            if item.get("evidence_id") not in seen_ids:
                combined.append(item)
                seen_ids.add(item.get("evidence_id"))
        return combined

    def apply_filters(
        self,
        corpus: List[Dict[str, Any]],
        req: RAGSearchRequest
    ) -> List[Dict[str, Any]]:
        """Strict pre-filtering before dense or lexical scoring."""
        filtered = []
        for item in corpus:
            # 1. Well ID filter
            if req.well_id and item.get("well_id", "").lower() != req.well_id.lower():
                continue

            # 2. Field filter
            if req.field and req.field.lower() not in item.get("field", "").lower():
                continue

            # 3. Basin filter
            if req.basin and req.basin.lower() not in item.get("basin", "").lower():
                continue

            # 4. Formation filter
            if req.formation:
                item_fmt = (item.get("formation") or "").lower()
                req_fmt = req.formation.lower()
                if req_fmt not in item_fmt and item_fmt not in req_fmt:
                    continue

            # 5. Event type filter
            if req.event_type:
                item_etype = (item.get("event_type") or "").lower()
                if item_etype != req.event_type.lower():
                    continue

            # 6. Depth range filter
            depth = item.get("depth_m")
            if depth is not None:
                if req.depth_from_m is not None and depth < req.depth_from_m:
                    continue
                if req.depth_to_m is not None and depth > req.depth_to_m:
                    continue
            elif req.depth_from_m is not None or req.depth_to_m is not None:
                continue  # Exclude items with unknown depth when depth range is explicitly requested

            # 7. Severity filter
            if req.severity and (item.get("severity") or "").lower() != req.severity.lower():
                continue

            filtered.append(item)
        return filtered

    def search(self, req: RAGSearchRequest) -> RAGSearchResponse:
        """Executes full hybrid search pipeline."""
        t0 = time.perf_counter()
        corpus = self.get_all_metadata()
        total_corpus = len(corpus)

        # 1. Strict Metadata Filtering
        candidates = self.apply_filters(corpus, req)
        filtered_count = len(candidates)

        applied_filters = {
            k: v for k, v in req.model_dump().items()
            if v is not None and k not in ("query", "top_k", "include_graph_expansion", "alpha")
        }

        if not candidates:
            return RAGSearchResponse(
                query=req.query,
                applied_filters=applied_filters,
                results=[],
                graph_context={},
                citations=[],
                retrieval_metadata={
                    "total_corpus": total_corpus,
                    "candidates_after_filtering": 0,
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                    "mode": "hybrid_vector_bm25",
                },
            )

        # 2. BM25 Lexical Scoring on candidate pool
        candidate_texts = [str(c.get("text", "")) for c in candidates]
        bm25 = BM25Index(candidate_texts)
        raw_bm25_scores = bm25.scores(req.query)
        max_bm25 = max(raw_bm25_scores) if raw_bm25_scores else 0.0

        # 3. Dense Vector Similarity (FAISS or fallback overlap)
        # Search over FAISS
        query_dense_results = self.faiss_index.search(req.query, k=min(len(corpus), 50))
        dist_map = {r["metadata"].get("evidence_id", r["metadata"].get("text")): r.get("distance", 1.0)
                    for r in query_dense_results}

        # 4. Score Fusion
        scored_candidates = []
        for idx, item in enumerate(candidates):
            text = item.get("text", "")
            key = item.get("evidence_id", text)
            dist = dist_map.get(key)
            if dist is not None:
                dense_sim = 1.0 / (1.0 + max(0.0, float(dist)))
            else:
                # Token overlap approximation for candidate if not in FAISS top-k
                q_tokens = set(tokenize(req.query))
                t_tokens = set(tokenize(text))
                overlap = len(q_tokens & t_tokens) / max(len(q_tokens | t_tokens), 1)
                dense_sim = round(overlap, 4)

            bm25_norm = (raw_bm25_scores[idx] / max_bm25) if max_bm25 > 0 else 0.0
            hybrid_score = round(req.alpha * dense_sim + (1.0 - req.alpha) * bm25_norm, 6)

            scored_candidates.append({
                "item": item,
                "dense_score": round(dense_sim, 4),
                "bm25_score": round(bm25_norm, 4),
                "hybrid_score": hybrid_score,
                "metadata": item,
            })

        # 5. Reranking using LexicalSemanticReranker
        reranked = self.reranker.rerank(req.query, scored_candidates, limit=req.top_k)

        # 6. GraphRAG Expansion & Assembly
        results = []
        citations = []
        global_graph_context = {}

        for rank_idx, candidate in enumerate(reranked):
            meta = candidate["metadata"]
            well_id = meta.get("well_id", "UNKNOWN")
            etype = meta.get("event_type", "other")
            depth_m = meta.get("depth_m")
            fmt = meta.get("formation")
            source_file = meta.get("source_file", "DDR_Report.pdf")
            source_page = meta.get("source_page", 1)

            # Expand graph context
            graph_ctx = None
            if req.include_graph_expansion:
                graph_ctx = expand_event_graph_context(
                    well_id=well_id,
                    event_type=etype,
                    depth_m=depth_m or 0.0,
                    formation=fmt,
                )
                if rank_idx == 0:
                    global_graph_context = graph_ctx

            citation = SourceCitation(
                document_name=source_file,
                page_number=source_page,
                section="Drilling Events" if etype != "other" else "Daily Report",
                source_excerpt=meta.get("text", "")[:300],
                bbox={"page": source_page, "x0": 72.0, "y0": 150.0, "x1": 540.0, "y1": 220.0} if source_page else None,
            )
            citations.append(citation)

            ev_item = EvidenceItem(
                evidence_id=meta.get("evidence_id") or f"EV-{well_id}-{rank_idx + 1}",
                well_id=well_id,
                well_name=meta.get("well_name") or well_id,
                event_type=etype,
                formation=fmt,
                depth_m=depth_m,
                event_summary=meta.get("text", ""),
                remedial_action=meta.get("remedial_action"),
                lessons_learned=meta.get("lessons_learned"),
                source_document=source_file,
                source_page=source_page,
                similarity_score=candidate.get("dense_score", 0.0),
                bm25_score=candidate.get("bm25_score", 0.0),
                rerank_score=candidate.get("rerank_score", candidate.get("hybrid_score", 0.0)),
                confidence=meta.get("confidence", 1.0),
                parameters=meta.get("parameters") or {},
                graph_context=graph_ctx,
                citation=citation,
            )
            results.append(ev_item)

        latency_ms = round((time.perf_counter() - t0) * 1000, 2)

        return RAGSearchResponse(
            query=req.query,
            applied_filters=applied_filters,
            results=results,
            graph_context=global_graph_context,
            citations=citations,
            retrieval_metadata={
                "total_corpus": total_corpus,
                "candidates_after_filtering": filtered_count,
                "results_returned": len(results),
                "latency_ms": latency_ms,
                "mode": "hybrid_vector_bm25_graphrag",
            },
        )
