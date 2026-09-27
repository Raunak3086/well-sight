import os
import json
import time
import faiss
import numpy as np
from .embed import get_embeddings, get_embedding
from tqdm import tqdm
import re

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX_PATH    = os.path.join(BASE_DIR, "data", "faiss_index.bin")
METADATA_PATH = os.path.join(BASE_DIR, "data", "faiss_metadata.json")


class FAISSIndex:
    def __init__(self, dim=384):
        self.dim = dim
        self.index = faiss.IndexFlatL2(dim)
        self.metadata = []  # maps faiss id -> {well_id, text, source_type}

    def add_texts(self, texts, metadatas):
        if not texts:
            return
        embeddings = get_embeddings(texts)
        if len(embeddings) != len(texts) or (len(embeddings) and len(embeddings[0]) != self.dim):
            raise ValueError(f"Embedding dimension mismatch; expected {self.dim}")
        self.index.add(np.array(embeddings).astype('float32'))
        self.metadata.extend(metadatas)

    def search(self, query, k=5, filter_well_ids=None):
        """Semantic search over the FAISS index.

        Args:
            query:  Natural-language query string.
            k:      Number of results to return.
            filter_well_ids:  Optional set/list of well_id strings.
                              When provided, only results whose well_id is in
                              this set are returned (post-filtering).  We
                              search with a wider net (k * 4) to compensate
                              for filtered-out results.
        """
        if self.index.ntotal == 0:
            return []

        try:
            query_emb = get_embedding(query)
        except RuntimeError:
            return self.keyword_search(query, k=k, filter_well_ids=filter_well_ids)
        query_emb_np = np.array([query_emb]).astype('float32')
        
        search_k = min(k * 4, self.index.ntotal) if filter_well_ids else k
        
        while True:
            distances, indices = self.index.search(query_emb_np, search_k)
            
            results = []
            for i, idx in enumerate(indices[0]):
                if idx == -1 or idx >= len(self.metadata):
                    continue
                meta = self.metadata[idx]
    
                # Apply well_id filter if provided
                if filter_well_ids and meta.get("well_id") not in filter_well_ids:
                    continue
    
                results.append({
                    "distance": float(distances[0][i]),
                    "metadata": meta
                })
                if len(results) >= k:
                    break
            
            if len(results) >= k or not filter_well_ids or search_k >= self.index.ntotal:
                break
                
            search_k = min(search_k * 2, self.index.ntotal)
            
        return results

    def keyword_search(self, query, k=5, filter_well_ids=None):
        """Dependency-free fallback ranked by token overlap."""
        query_tokens = set(re.findall(r"[a-z0-9]+", query.casefold()))
        ranked = []
        for meta in self.metadata:
            if filter_well_ids and meta.get("well_id") not in filter_well_ids:
                continue
            text_tokens = set(re.findall(r"[a-z0-9]+", str(meta.get("text", "")).casefold()))
            overlap = len(query_tokens & text_tokens) / len(query_tokens | text_tokens) if query_tokens and text_tokens else 0.0
            if overlap > 0:
                ranked.append({"distance": round(1.0 - overlap, 6), "metadata": meta})
        return sorted(ranked, key=lambda item: item["distance"])[:k]

    def save(self):
        os.makedirs(os.path.dirname(INDEX_PATH), exist_ok=True)
        index_tmp = INDEX_PATH + ".tmp"
        metadata_tmp = METADATA_PATH + ".tmp"
        faiss.write_index(self.index, index_tmp)
        with open(metadata_tmp, 'w', encoding='utf-8') as f:
            json.dump(self.metadata, f)
        os.replace(index_tmp, INDEX_PATH)
        os.replace(metadata_tmp, METADATA_PATH)

    def load(self):
        if os.path.exists(INDEX_PATH) and os.path.exists(METADATA_PATH):
            try:
                loaded_index = faiss.read_index(INDEX_PATH)
                with open(METADATA_PATH, 'r', encoding='utf-8') as f:
                    metadata = json.load(f)
                if loaded_index.d != self.dim or loaded_index.ntotal != len(metadata):
                    raise ValueError("FAISS index and metadata are inconsistent")
                self.index = loaded_index
                self.metadata = metadata
                return True
            except Exception as exc:
                print(f"Warning: Could not load FAISS index: {exc}")
                self.index = faiss.IndexFlatL2(self.dim)
                self.metadata = []
        return False


def build_index_from_structured(directory=None):
    """Extracts lessons_learned and event descriptions from structured data
    and builds the FAISS vector index."""
    if directory is None:
        directory = os.path.join(BASE_DIR, "data", "structured")

    index = FAISSIndex()
    texts = []
    metadatas = []

    if not os.path.exists(directory):
        print(f"Directory {directory} does not exist.")
        return

    t0 = time.perf_counter()
    files = sorted([f for f in os.listdir(directory) if f.endswith("_structured.json")])

    for filename in tqdm(files, desc="  Reading structured files", unit="file",
                         bar_format="  {l_bar}{bar}| {n_fmt}/{total_fmt} [{elapsed}]"):
        filepath = os.path.join(directory, filename)
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                data = json.load(f)
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Warning: skipping invalid structured file {filename}: {exc}")
            continue

        well_id = data.get("well_id")
        source_file = data.get("source_filename", filename.removesuffix("_structured.json"))
        source_pages = data.get("extraction_sources", [])
        page_label = ", ".join(str(page) for page in source_pages) if source_pages else "unknown"
        well_name = data.get("well_name", well_id)
        field_name = data.get("field_name") or data.get("field", "")
        basin = data.get("basin", "")
        lessons = data.get("lessons_learned_text", "")

        if lessons:
            texts.append(lessons)
            metadatas.append({
                "evidence_id": f"EV-LESSON-{well_id}",
                "well_id": well_id,
                "well_name": well_name,
                "text": lessons,
                "source_type": "lessons_learned",
                "source_file": source_file,
                "source_pages": source_pages,
                "source_label": f"{well_id} — {source_file}, page(s) {page_label}",
                "field": field_name,
                "basin": basin,
                "formation": data.get("formation") or (data["formations"][0]["name"] if data.get("formations") else None),
                "lessons_learned": lessons
            })

        for ev_idx, event in enumerate(data.get("drilling_events", [])):
            desc = event.get("description")
            etype = event.get("event_type", "other")
            if desc:
                page_num = event.get("source_page") or (source_pages[0] if source_pages else 1)
                texts.append(desc)
                metadatas.append({
                    "evidence_id": event.get("event_id") or f"EV-{well_id}-{etype}-{ev_idx + 1}",
                    "well_id": well_id,
                    "well_name": well_name,
                    "text": desc,
                    "source_type": f"event_{etype}",
                    "event_type": etype,
                    "source_file": event.get("source_document") or source_file,
                    "source_page": page_num,
                    "source_pages": [page_num] if page_num else source_pages,
                    "source_label": f"{well_name} — {event.get('source_document') or source_file}, page {page_num}",
                    "formation": event.get("formation"),
                    "depth_m": event.get("depth_m"),
                    "severity": event.get("severity", "moderate"),
                    "field": field_name,
                    "basin": basin,
                    "remedial_action": event.get("remedial_action", ""),
                    "lessons_learned": event.get("lessons_learned", ""),
                    "parameters": event.get("parameters") or {},
                    "confidence": event.get("confidence", 1.0)
                })

    print(f"  Embedding {len(texts)} text chunks...")
    t_embed = time.perf_counter()
    index.add_texts(texts, metadatas)
    embed_elapsed = time.perf_counter() - t_embed
    index.save()
    total_elapsed = time.perf_counter() - t0
    print(f"  [Timer]  FAISS Indexing: {total_elapsed:.2f}s total | {len(texts)} chunks | Embedding: {embed_elapsed:.2f}s | Save: {total_elapsed - embed_elapsed:.2f}s")
    return len(texts)
