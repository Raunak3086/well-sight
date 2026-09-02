# Utilities Module (`utils/`)

## 1. Overview

The `utils/` module provides shared foundational utilities across the **Well-Sight** platform. Its primary component is [`llm_client.py`](file:///d:/PROJECTS/well-sight/utils/llm_client.py), which implements a unified Large Language Model (LLM) client interface abstraction. 

By leveraging the official `openai` Python SDK with dual-target routing, the module abstracts whether inference is executed via a local, air-gapped **Ollama** instance or through cloud-hosted **OpenAI** API endpoints. This enables seamless switching between privacy-preserving, on-premise local deployments (ideal for confidential well logging and proprietary drilling datasets) and high-throughput cloud endpoints without modifying downstream application code.

### Primary Consumers
- **[`extraction/llm_extract.py`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py)**: Performs parallel structured data extraction, schema validation, and tool/function calling from raw drilling reports.
- **[`api/main.py`](file:///d:/PROJECTS/well-sight/api/main.py)**: Drives the conversational Retrieval-Augmented Generation (RAG) assistant (`/api/rag/chat`) to answer natural language drilling engineering queries using contextual vector search chunks.

---

## 2. Directory Structure

```text
utils/
├── __init__.py       # Package marker
├── llm_client.py     # Centralized LLM client factory & provider configuration
└── UTILS.md          # Architecture and technical documentation
```

### File Manifest

| File | Type | Description |
| :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/utils/__init__.py) | Python Module | Package initialization marker exposing the `utils` namespace. |
| [`llm_client.py`](file:///d:/PROJECTS/well-sight/utils/llm_client.py) | Python Script | Loads environment configuration and exports the shared [`client`](file:///d:/PROJECTS/well-sight/utils/llm_client.py#L10-L18) instance and [`MODEL`](file:///d:/PROJECTS/well-sight/utils/llm_client.py#L12-L18) string. |
| [`UTILS.md`](file:///d:/PROJECTS/well-sight/utils/UTILS.md) | Markdown | Comprehensive module documentation and deployment guide. |

---

## 3. Provider Architecture & Configuration

The client relies on the OpenAI-compatible REST API specification. Ollama natively exposes an OpenAI-compatible `/v1` endpoint (e.g., `http://localhost:11434/v1`), allowing the standard `openai.OpenAI` client to interact with either provider by simply swapping `base_url`, `api_key`, and `model`.

### Architecture Flow

```mermaid
flowchart TD
    subgraph EnvInit [Environment Initialization]
        A[".env Configuration"] --> B["load_dotenv(BASE_DIR/.env)"]
        B --> C{"LLM_PROVIDER"}
    end

    subgraph ProviderSelection [Provider Selection]
        C -- "openai" --> D["OpenAI Cloud Client"]
        C -- "ollama (default)" --> E["Ollama Local Client"]
    end

    subgraph ClientExport [Exports]
        D --> F["client: OpenAI instance<br/>MODEL: 'gpt-4o-mini' / $OPENAI_MODEL"]
        E --> G["client: OpenAI instance<br/>MODEL: 'llama3.1' / $OLLAMA_MODEL"]
    end

    subgraph Consumers [Downstream Modules]
        F --> H["extraction/llm_extract.py<br/>(Structured Extraction)"]
        G --> H
        F --> I["api/main.py<br/>(RAG Chat & Q&A)"]
        G --> I
    end
```

### Provider Configuration Matrix

| Parameter / Feature | Ollama (`LLM_PROVIDER=ollama`) | OpenAI (`LLM_PROVIDER=openai`) |
| :--- | :--- | :--- |
| **Deployment Target** | Local machine, edge server, or on-prem cluster | Managed OpenAI Cloud Infrastructure |
| **Default Base URL** | `http://localhost:11434/v1` | `https://api.openai.com/v1` (SDK Default) |
| **Default Model** | `llama3.1` (or `llama3.1:8b`, `qwen2.5`) | `gpt-4o-mini` |
| **Authentication** | Dummy key (`api_key="ollama"`) | Valid OpenAI API Key (`sk-...`) |
| **Network Requirement** | Localhost / Private LAN (Offline capable) | Outbound HTTPS internet access |
| **Function/Tool Calling** | Supported on models with native tool support | Full native JSON schema / Tool call support |
| **Data Privacy** | 100% On-Premise; zero external transmission | Data transmitted to OpenAI API servers |

---

## 4. Environment Variables Reference

Configuration values are resolved on module import from the root `.env` file via `python-dotenv`.

| Variable | Type | Default | Provider | Description |
| :--- | :--- | :--- | :--- | :--- |
| `LLM_PROVIDER` | `string` | `ollama` | Both | Provider selector. Case-insensitive; accepts `ollama` or `openai`. |
| `OLLAMA_BASE_URL` | `string` | `http://localhost:11434/v1` | Ollama | Base URL of the Ollama instance including the `/v1` compatibility path. |
| `OLLAMA_MODEL` | `string` | `llama3.1` | Ollama | Model tag pulled into the local Ollama daemon (e.g., `llama3.1`, `mistral`). |
| `OPENAI_API_KEY` | `string` | _None_ | OpenAI | Secret API key for OpenAI authentication (`sk-...`). Required if provider is `openai`. |
| `OPENAI_MODEL` | `string` | `gpt-4o-mini` | OpenAI | Model identifier on OpenAI (e.g., `gpt-4o-mini`, `gpt-4o`). |

> [!NOTE]
> `BASE_DIR` is dynamically computed relative to [`llm_client.py`](file:///d:/PROJECTS/well-sight/utils/llm_client.py#L5-L6) (`os.path.dirname(os.path.dirname(os.path.abspath(__file__)))`), ensuring `.env` is reliably discovered regardless of the current working directory.

### Example Configuration Snippets

#### Local / On-Premise Ollama Configuration (`.env`)
```bash
# Provider Selection
LLM_PROVIDER=ollama

# Ollama Settings
OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=llama3.1
```

#### Cloud OpenAI Configuration (`.env`)
```bash
# Provider Selection
LLM_PROVIDER=openai

# OpenAI Settings
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
OPENAI_MODEL=gpt-4o-mini
```

---

## 5. Usage Examples

### 5.1 Basic Import and Direct Chat Completion

Downstream modules import [`client`](file:///d:/PROJECTS/well-sight/utils/llm_client.py#L10-L18) and [`MODEL`](file:///d:/PROJECTS/well-sight/utils/llm_client.py#L12-L18) directly from `utils.llm_client`:

```python
from utils.llm_client import client, MODEL

response = client.chat.completions.create(
    model=MODEL,
    messages=[
        {"role": "system", "content": "You are a petroleum engineer assistant."},
        {"role": "user", "content": "What are common signs of a kick while drilling?"}
    ],
    temperature=0.2
)

print(response.choices[0].message.content)
```

### 5.2 Structured Data Extraction with Function / Tool Calling

In [`extraction/llm_extract.py`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py), the client uses function definitions to extract strongly-typed JSON records conforming to `schema.json`:

```python
from utils.llm_client import client, MODEL

def extract_well_data_from_text(raw_text: str, well_schema: dict) -> dict:
    system_prompt = (
        "You are an expert drilling engineer and data extractor. "
        "Extract the well information from the provided text and format it "
        "EXACTLY according to the JSON schema."
    )
    
    response = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Extract well data from:\n\n{raw_text}"}
        ],
        tools=[{
            "type": "function",
            "function": {
                "name": "extract_well_data",
                "description": "Extracts structured well data from report text",
                "parameters": well_schema
            }
        }],
        tool_choice={"type": "function", "function": {"name": "extract_well_data"}}
    )
    
    tool_call = response.choices[0].message.tool_calls[0]
    return tool_call.function.arguments
```

### 5.3 RAG Conversational Q&A Endpoint

In [`api/main.py`](file:///d:/PROJECTS/well-sight/api/main.py), the client synthesizes answers using retrieved context from FAISS vector search:

```python
from utils.llm_client import client, MODEL

def answer_rag_query(context: str, query: str) -> str:
    system_prompt = (
        "You are a drilling expert assistant. "
        "Answer the user's question based ONLY on the provided context."
    )
    prompt = f"Context:\n{context}\n\nQuestion: {query}"

    response = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt}
        ]
    )
    return response.choices[0].message.content
```

---

## 6. On-Premise vs Cloud Deployment

Well construction, subsurface telemetry, and daily drilling reports often contain proprietary, legally restricted, or competitive exploration data. The dual-provider architecture supports both deployment scenarios depending on enterprise security requirements.

### Comparison Table

| Dimension | On-Premise (Ollama) | Cloud (OpenAI) |
| :--- | :--- | :--- |
| **Data Privacy & IP** | **Air-gapped / Zero Egress**: Data never leaves local infrastructure or rig network. | Data transmitted over TLS to third-party cloud infrastructure. |
| **Regulatory Compliance** | Complies with strict data sovereignty laws and internal oilfield data restrictions. | Requires enterprise DPA (Data Processing Agreement) and Zero Data Retention. |
| **Hardware Requirements** | GPU/VRAM dependent (e.g., NVIDIA RTX 4090 / A100 / Apple Silicon with $\ge 16\text{ GB}$ VRAM). | Minimal client hardware (lightweight HTTP requests). |
| **Infrastructure Cost** | Fixed hardware capital expenditure (CapEx); zero per-token inference charges. | Variable operational expenditure (OpEx); pay-per-token model. |
| **Latency & Concurrency** | Limited by local hardware compute capacity and batch queue depth. | Highly scalable concurrent throughput backed by elastic cloud clusters. |
| **Model Versatility** | Open weights (e.g., Llama 3.1 8B/70B, Qwen 2.5, DeepSeek); can be fine-tuned. | Proprietary frontier models (`gpt-4o`, `gpt-4o-mini`); updated continuously. |
| **Offline / Edge Support** | Fully functional on offshore rigs, remote field camps, and vessels without satellite link. | Fails if internet or satellite uplink is degraded or unavailable. |

> [!IMPORTANT]
> **Edge & Rig Deployment Recommendation**: For remote exploration units or air-gapped environments without continuous Starlink/VSAT connectivity, deploy with `LLM_PROVIDER=ollama`. For centralized enterprise hubs with high document throughput, `LLM_PROVIDER=openai` provides superior speed and lower concurrency latency.

---

## 7. Dependencies & Installation

The `utils/` package relies on two core external libraries:

```toml
openai>=1.30.0
python-dotenv>=1.0.0
```

### Dependency Details

1. **[`openai`](https://pypi.org/project/openai/)**:
   - Official Python SDK used for both OpenAI cloud endpoints and Ollama's local OpenAI-compatible `/v1` server.
   - Provides native typing, connection pooling, and standard streaming/tool call interfaces.

2. **[`python-dotenv`](https://pypi.org/project/python-dotenv/)**:
   - Parses the root `.env` file to inject runtime environment variables into `os.environ`.

### Installation

Install required dependencies in your active Python environment:

```bash
pip install openai python-dotenv
```
