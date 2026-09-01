import warnings
import logging

# Suppress urllib3 and requests dependency warnings
warnings.filterwarnings("ignore")
logging.getLogger("urllib3").setLevel(logging.ERROR)

# Suppress HuggingFace transformers logging (like UNEXPECTED position_ids)
import os
from functools import lru_cache

@lru_cache(maxsize=1)
def get_model():
    """Load the embedding model only when a search/build actually needs it."""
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
            "Install/cache it or set EMBEDDING_MODEL to an available model."
        ) from exc

def get_embedding(text):
    """Returns the embedding vector for a given text."""
    return get_model().encode(text)

def get_embeddings(texts):
    """Returns the embedding vectors for a list of texts."""
    return get_model().encode(texts)
