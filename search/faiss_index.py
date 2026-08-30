import os
import json
import faiss
import numpy as np
from .embed import get_embeddings, get_embedding

INDEX_PATH = "data/faiss_index.bin"
METADATA_PATH = "data/faiss_metadata.json"

class FAISSIndex:
    def __init__(self, dim=384):
        self.dim = dim
        self.index = faiss.IndexFlatL2(dim)
        self.metadata = [] # maps faiss id to {well_id, text, source_doc}
        
    def add_texts(self, texts, metadatas):
        if not texts:
            return
            
        embeddings = get_embeddings(texts)
        self.index.add(np.array(embeddings).astype('float32'))
        self.metadata.extend(metadatas)
        
    def search(self, query, k=5):
        if self.index.ntotal == 0:
            return []
            
        query_emb = get_embedding(query)
        distances, indices = self.index.search(np.array([query_emb]).astype('float32'), k)
        
        results = []
        for i, idx in enumerate(indices[0]):
            if idx != -1 and idx < len(self.metadata):
                results.append({
                    "distance": float(distances[0][i]),
                    "metadata": self.metadata[idx]
                })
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

def build_index_from_structured(directory="data/structured"):
    """Extracts lessons_learned and descriptions from structured data and builds FAISS index."""
    index = FAISSIndex()
    
    texts = []
    metadatas = []
    
    if not os.path.exists(directory):
        print(f"Directory {directory} does not exist.")
        return
        
    for filename in os.listdir(directory):
        if filename.endswith(".json"):
            filepath = os.path.join(directory, filename)
            with open(filepath, 'r') as f:
                data = json.load(f)
                
            well_id = data.get("well_id")
            lessons = data.get("lessons_learned_text")
            
            if lessons:
                texts.append(lessons)
                metadatas.append({"well_id": well_id, "text": lessons, "source_type": "lessons_learned"})
                
            for event in data.get("drilling_events", []):
                desc = event.get("description")
                if desc:
                    texts.append(desc)
                    metadatas.append({"well_id": well_id, "text": desc, "source_type": f"event_{event.get('event_type')}"})
                    
    print(f"Adding {len(texts)} chunks to FAISS index...")
    index.add_texts(texts, metadatas)
    index.save()
    print("FAISS index saved successfully.")
