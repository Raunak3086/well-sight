import os
import json
import faiss
import numpy as np
from .embed import get_embeddings, get_embedding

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

        query_emb = get_embedding(query)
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

    def save(self):
        os.makedirs(os.path.dirname(INDEX_PATH), exist_ok=True)
        faiss.write_index(self.index, INDEX_PATH)
        with open(METADATA_PATH, 'w') as f:
            json.dump(self.metadata, f)

    def load(self):
        if os.path.exists(INDEX_PATH) and os.path.exists(METADATA_PATH):
            self.index = faiss.read_index(INDEX_PATH)
            with open(METADATA_PATH, 'r') as f:
                self.metadata = json.load(f)
            return True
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

    for filename in os.listdir(directory):
        if filename.endswith("_structured.json"):
            filepath = os.path.join(directory, filename)
            with open(filepath, 'r') as f:
                data = json.load(f)

            well_id = data.get("well_id")
            lessons = data.get("lessons_learned_text")

            if lessons:
                texts.append(lessons)
                metadatas.append({"well_id": well_id, "text": lessons,
                                   "source_type": "lessons_learned"})

            for event in data.get("drilling_events", []):
                desc = event.get("description")
                if desc:
                    texts.append(desc)
                    metadatas.append({"well_id": well_id, "text": desc,
                                       "source_type": f"event_{event.get('event_type')}"})

    print(f"Adding {len(texts)} chunks to FAISS index...")
    index.add_texts(texts, metadatas)
    index.save()
    print("FAISS index saved successfully.")
