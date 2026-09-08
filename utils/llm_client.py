import os
from openai import OpenAI
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "ollama").lower()
OLLAMA_NUM_CTX = int(os.environ.get("OLLAMA_NUM_CTX", "8192"))

if LLM_PROVIDER == "openai":
    base_url = os.environ.get("OPENAI_BASE_URL")
    kwargs = {"api_key": os.environ.get("OPENAI_API_KEY")}
    if base_url:
        kwargs["base_url"] = base_url
    client = OpenAI(**kwargs)
    MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
    EXTRA_BODY = {}
else:
    client = OpenAI(
        base_url=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1"),
        api_key="ollama"
    )
    MODEL = os.environ.get("OLLAMA_MODEL", "llama3")
    # Passes options to Ollama via extra_body so 8k context fits 100% in GPU VRAM
    EXTRA_BODY = {"extra_body": {"options": {"num_ctx": OLLAMA_NUM_CTX}}}
