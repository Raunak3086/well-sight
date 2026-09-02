"""Explainable second-stage reranking for hybrid retrieval candidates."""

from .bm25 import tokenize


class LexicalSemanticReranker:
    """Rerank a small candidate set without an LLM or extra model download."""

    def rerank(self, query, candidates, limit):
        query_terms = set(tokenize(query))
        if not candidates:
            return []
        max_hybrid_score = max(item.get("hybrid_score", 0.0) for item in candidates) or 1.0
        for candidate in candidates:
            document_terms = set(tokenize(candidate.get("metadata", {}).get("text", "")))
            coverage = len(query_terms & document_terms) / len(query_terms) if query_terms else 0.0
            candidate["term_coverage"] = round(coverage, 4)
            candidate["rerank_score"] = round(0.72 * (candidate.get("hybrid_score", 0.0) / max_hybrid_score) + 0.28 * coverage, 6)
        return sorted(candidates, key=lambda item: item["rerank_score"], reverse=True)[:limit]
