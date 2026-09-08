import os
import warnings
import logging
from functools import lru_cache

# Suppress urllib3 and requests dependency warnings
warnings.filterwarnings("ignore")
logging.getLogger("urllib3").setLevel(logging.ERROR)

@lru_cache(maxsize=1)
def get_model():
    """Load the sentence-transformers model (all-MiniLM-L6-v2, 384-d) for fast, free local embeddings."""
    model_name = os.environ.get("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
    if os.environ.get("HF_HUB_OFFLINE", "0").lower() in {"1", "true", "yes"}:
        os.environ["HF_HUB_OFFLINE"] = "1"
    try:
        import transformers
        transformers.logging.set_verbosity_error()
        from sentence_transformers import SentenceTransformer
        return SentenceTransformer(model_name)
    except Exception as exc:
        raise RuntimeError(
            f"Embedding model '{model_name}' is unavailable. "
            "Install sentence-transformers or set EMBEDDING_MODEL to an available model."
        ) from exc

def get_embedding(text):
    """Returns the embedding vector for a given text."""
    return get_model().encode(text)

def get_embeddings(texts):
    """Returns the embedding vectors for a list of texts."""
    if not texts:
        return []
    return get_model().encode(texts)
