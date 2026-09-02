import json
import os

import faiss
import numpy as np

from .bm25 import BM25Index
from .embed import get_embedding, get_embeddings
from .rerank import LexicalSemanticReranker

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX_PATH = os.path.join(BASE_DIR, "data", "faiss_index.bin")
METADATA_PATH = os.path.join(BASE_DIR, "data", "faiss_metadata.json")


class FAISSIndex:
    """HNSW vector retrieval, BM25 lexical retrieval, and deterministic reranking.

    Existing persisted IndexFlatL2 indexes are migrated to HNSW from their
    stored vectors, so the upgrade does not invoke embedding or extraction.
    """

    def __init__(self, dim=1024):
        self.dim = dim
        self.hnsw_m = int(os.environ.get("FAISS_HNSW_M", "32"))
        self.ef_construction = int(os.environ.get("FAISS_HNSW_EF_CONSTRUCTION", "200"))
        self.ef_search = int(os.environ.get("FAISS_HNSW_EF_SEARCH", "64"))
        self.index = self._new_hnsw_index()
        self.metadata = []
        self.bm25 = BM25Index()
        self.reranker = LexicalSemanticReranker()

    def _new_hnsw_index(self):
        index = faiss.IndexHNSWFlat(self.dim, self.hnsw_m, faiss.METRIC_L2)
        index.hnsw.efConstruction = self.ef_construction
        index.hnsw.efSearch = self.ef_search
        return index

    def _rebuild_bm25(self):
        self.bm25.build(meta.get("text", "") for meta in self.metadata)

    def _ensure_bm25(self):
        if len(self.bm25.document_lengths) != len(self.metadata):
            self._rebuild_bm25()

    def add_texts(self, texts, metadatas):
        if not texts:
            return
        embeddings = get_embeddings(texts)
        if len(embeddings) == 0:
            return
        embedding_dimension = len(embeddings[0])
        if self.index.ntotal == 0 and self.dim != embedding_dimension:
            self.dim = embedding_dimension
            self.index = self._new_hnsw_index()
        if len(embeddings) != len(texts) or embedding_dimension != self.dim:
            raise ValueError(f"Embedding dimension mismatch; expected {self.dim}, got {embedding_dimension}")
        self.index.add(np.asarray(embeddings, dtype="float32"))
        self.metadata.extend(metadatas)
        self._rebuild_bm25()

    def _vector_search(self, query, k, filter_well_ids=None):
        if self.index.ntotal == 0:
            return []
        try:
            query_embedding = get_embedding(query)
        except RuntimeError:
            return []
        search_k = min(max(k, self.ef_search), self.index.ntotal)
        self.index.hnsw.efSearch = max(self.ef_search, search_k)
        distances, indices = self.index.search(np.asarray([query_embedding], dtype="float32"), search_k)
        results = []
        for position, index_id in enumerate(indices[0], start=1):
            if index_id == -1 or index_id >= len(self.metadata):
                continue
            metadata = self.metadata[index_id]
            if filter_well_ids and metadata.get("well_id") not in filter_well_ids:
                continue
            results.append({
                "id": int(index_id),
                "distance": float(distances[0][position - 1]),
                "metadata": metadata,
                "vector_rank": position,
            })
            if len(results) >= k:
                break
        return results

    def bm25_search(self, query, k=5, filter_well_ids=None):
        self._ensure_bm25()
        results = []
        for index_id, score in enumerate(self.bm25.scores(query)):
            if score <= 0:
                continue
            metadata = self.metadata[index_id]
            if filter_well_ids and metadata.get("well_id") not in filter_well_ids:
                continue
            results.append({"id": index_id, "bm25_score": float(score), "metadata": metadata})
        results.sort(key=lambda item: item["bm25_score"], reverse=True)
        for rank, result in enumerate(results[:k], start=1):
            result["bm25_rank"] = rank
            result["distance"] = round(1.0 / (1.0 + result["bm25_score"]), 6)
        return results[:k]

    def keyword_search(self, query, k=5, filter_well_ids=None):
        """Backward-compatible name for the BM25 lexical-search path."""
        return self.bm25_search(query, k=k, filter_well_ids=filter_well_ids)

    def _fuse_and_rerank(self, query, vector_results, bm25_results, k):
        fused = {}
        rrf_constant = 60
        for result in vector_results:
            candidate = fused.setdefault(result["id"], {"id": result["id"], "metadata": result["metadata"]})
            candidate.update(result)
            candidate["hybrid_score"] = candidate.get("hybrid_score", 0.0) + 1.0 / (rrf_constant + result["vector_rank"])
        for result in bm25_results:
            candidate = fused.setdefault(result["id"], {"id": result["id"], "metadata": result["metadata"]})
            candidate.update(result)
            candidate["hybrid_score"] = candidate.get("hybrid_score", 0.0) + 1.0 / (rrf_constant + result["bm25_rank"])
        candidates = sorted(fused.values(), key=lambda item: item["hybrid_score"], reverse=True)
        return self.reranker.rerank(query, candidates, limit=k)

    def search(self, query, k=5, filter_well_ids=None):
        """Retrieve via HNSW and BM25, fuse with RRF, then rerank candidates."""
        if not self.metadata:
            return []
        candidate_k = min(max(k * 8, 20), len(self.metadata))
        vector_results = self._vector_search(query, candidate_k, filter_well_ids)
        bm25_results = self.bm25_search(query, candidate_k, filter_well_ids)
        return self._fuse_and_rerank(query, vector_results, bm25_results, k)

    def save(self):
        os.makedirs(os.path.dirname(INDEX_PATH), exist_ok=True)
        index_tmp = INDEX_PATH + ".tmp"
        metadata_tmp = METADATA_PATH + ".tmp"
        faiss.write_index(self.index, index_tmp)
        with open(metadata_tmp, "w", encoding="utf-8") as handle:
            json.dump(self.metadata, handle)
        os.replace(index_tmp, INDEX_PATH)
        os.replace(metadata_tmp, METADATA_PATH)

    def load(self):
        if not (os.path.exists(INDEX_PATH) and os.path.exists(METADATA_PATH)):
            return False
        try:
            loaded_index = faiss.read_index(INDEX_PATH)
            with open(METADATA_PATH, "r", encoding="utf-8") as handle:
                metadata = json.load(handle)
            if loaded_index.ntotal != len(metadata):
                raise ValueError("FAISS index and metadata are inconsistent")
            self.dim = loaded_index.d
            self.metadata = metadata
            if hasattr(loaded_index, "hnsw"):
                self.index = loaded_index
                self.index.hnsw.efSearch = self.ef_search
            else:
                vectors = loaded_index.reconstruct_n(0, loaded_index.ntotal)
                self.index = self._new_hnsw_index()
                self.index.add(np.asarray(vectors, dtype="float32"))
                self.save()
            self._rebuild_bm25()
            return True
        except Exception as exc:
            print(f"Warning: Could not load FAISS index: {exc}")
            self.index = self._new_hnsw_index()
            self.metadata = []
            self._rebuild_bm25()
            return False


def build_index_from_structured(directory=None):
    """Build the HNSW/BM25 corpus from structured lessons learned and events."""
    if directory is None:
        directory = os.path.join(BASE_DIR, "data", "structured")
    index = FAISSIndex()
    texts, metadatas = [], []
    if not os.path.exists(directory):
        print(f"Directory {directory} does not exist.")
        return
    for filename in sorted(os.listdir(directory)):
        if not filename.endswith("_structured.json"):
            continue
        filepath = os.path.join(directory, filename)
        try:
            with open(filepath, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Warning: skipping invalid structured file {filename}: {exc}")
            continue
        well_id = data.get("well_id")
        source_file = data.get("source_filename", filename.removesuffix("_structured.json"))
        source_pages = data.get("extraction_sources", [])
        page_label = ", ".join(str(page) for page in source_pages) if source_pages else "unknown"
        lessons = data.get("lessons_learned_text")
        if lessons:
            texts.append(lessons)
            metadatas.append({"well_id": well_id, "text": lessons, "source_type": "lessons_learned",
                              "source_file": source_file, "source_pages": source_pages,
                              "source_label": f"{well_id} - {source_file}, page(s) {page_label}"})
        for event in data.get("drilling_events", []):
            description = event.get("description")
            if description:
                texts.append(description)
                metadatas.append({"well_id": well_id, "text": description,
                                  "source_type": f"event_{event.get('event_type')}", "source_file": source_file,
                                  "source_pages": source_pages,
                                  "source_label": f"{well_id} - {source_file}, page(s) {page_label}"})
    print(f"Adding {len(texts)} chunks to HNSW/BM25 indexes...")
    index.add_texts(texts, metadatas)
    index.save()
    print("HNSW/BM25 indexes saved successfully.")
    return len(texts)
