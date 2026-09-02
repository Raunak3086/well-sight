import os
import warnings
import logging
from functools import lru_cache
from dotenv import load_dotenv
from openai import OpenAI

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

# Suppress urllib3 and requests dependency warnings
warnings.filterwarnings("ignore")
logging.getLogger("urllib3").setLevel(logging.ERROR)


@lru_cache(maxsize=1)
def get_ollama_client():
    """Returns the OpenAI-compatible client for local Ollama embeddings."""
    base_url = (
        os.environ.get("OLLAMA_EMBED_BASE_URL")
        or os.environ.get("OLLAMA_BASE_URL")
        or "http://localhost:11434/v1"
    )
    timeout = float(os.environ.get("OLLAMA_TIMEOUT", "60.0"))
    return OpenAI(base_url=base_url, api_key="ollama", timeout=timeout)


@lru_cache(maxsize=1)
def get_gemini_cloud_client():
    """Returns the OpenAI-compatible client configured for Gemini Cloud API embeddings."""
    api_key = (
        os.environ.get("GEMINI_API_KEY")
        or os.environ.get("GOOGLE_API_KEY")
        or os.environ.get("OPENAI_API_KEY")
        or ""
    )
    base_url = (
        os.environ.get("GEMINI_EMBEDDING_BASE_URL")
        or os.environ.get("GOOGLE_EMBEDDING_BASE_URL")
        or "https://generativelanguage.googleapis.com/v1beta/openai/"
    )
    timeout = float(os.environ.get("GEMINI_API_TIMEOUT", "30.0"))
    return OpenAI(api_key=api_key, base_url=base_url, timeout=timeout)


def _call_embeddings_with_fallback(texts):
    """Tries local Ollama first; if unavailable/failed, falls back to Gemini Cloud API."""
    ollama_model = (
        os.environ.get("OLLAMA_EMBED_MODEL")
        or os.environ.get("OLLAMA_MODEL")
        or "bge-m3"
    )
    use_local = os.environ.get("USE_LOCAL_OLLAMA_EMBED", "1").lower() in {"1", "true", "yes"}

    if use_local:
        try:
            ollama_client = get_ollama_client()
            resp = ollama_client.embeddings.create(
                model=ollama_model,
                input=texts
            )
            sorted_data = sorted(resp.data, key=lambda x: x.index)
            return [item.embedding for item in sorted_data]
        except Exception as ollama_err:
            logging.info(
                f"[Embeddings] Local Ollama not present/reachable ({ollama_err}). "
                f"Falling back to Gemini Cloud API..."
            )

    # Fallback to Gemini Cloud API
    gemini_client = get_gemini_cloud_client()
    gemini_model = (
        os.environ.get("GEMINI_EMBEDDING_MODEL")
        or os.environ.get("EMBEDDING_MODEL")
        or "text-embedding-004"
    )
    try:
        resp = gemini_client.embeddings.create(
            model=gemini_model,
            input=texts
        )
        sorted_data = sorted(resp.data, key=lambda x: x.index)
        return [item.embedding for item in sorted_data]
    except Exception as gemini_err:
        raise RuntimeError(
            f"All embedding options failed. Local Ollama failed and Gemini Cloud API failed for model '{gemini_model}': {gemini_err}"
        ) from gemini_err


def get_embedding(text):
    """Returns the embedding vector for a single text string."""
    results = _call_embeddings_with_fallback([text])
    if not results:
        raise RuntimeError("No embedding returned from embedding provider.")
    return results[0]


def get_embeddings(texts, batch_size=32):
    """Returns the embedding vectors for a list of texts in batches with automatic fallback."""
    if not texts:
        return []
    all_embeddings = []
    for i in range(0, len(texts), batch_size):
        batch = texts[i:i + batch_size]
        batch_embs = _call_embeddings_with_fallback(batch)
        all_embeddings.extend(batch_embs)
    return all_embeddings
