# Search & Vector Indexing Module (`search/`)

The `search/` module provides semantic vector search and dependency-free keyword fallback capabilities for the **eRTMAC-NWIS** drilling intelligence platform. It powers Retrieval-Augmented Generation (RAG) across historical End-of-Well Reports (EOWRs), Daily Drilling Reports (DDRs), incident logs, and structured lessons learned.

---

## Table of Contents

1. [Overview & Architecture](#overview--architecture)
2. [Directory Structure](#directory-structure)
3. [Search Architecture Diagram](#search-architecture-diagram)
4. [File Descriptions & API Reference](#file-descriptions--api-reference)
   - [`search/embed.py`](#searchembedpy)
     - [`get_model`](#get_model)
     - [`get_embedding`](#get_embeddingtext)
     - [`get_embeddings`](#get_embeddingstexts)
   - [`search/faiss_index.py`](#searchfaiss_indexpy)
     - [`FAISSIndex` Class](#faissindex-class)
     - [`FAISSIndex.__init__`](#faissindex__init__dim384)
     - [`FAISSIndex.add_texts`](#faissindexadd_textstexts-metadatas)
     - [`FAISSIndex.search`](#faissindexsearchquery-k5-filter_well_idsnone)
     - [`FAISSIndex.keyword_search`](#faissindexkeyword_searchquery-k5-filter_well_idsnone)
     - [`FAISSIndex.save`](#faissindexsave)
     - [`FAISSIndex.load`](#faissindexload)
     - [`build_index_from_structured`](#build_index_from_structureddirectorynone)
5. [Location-Scoped Search](#location-scoped-search)
6. [Keyword Fallback Mechanism](#keyword-fallback-mechanism)
7. [Index Building Process](#index-building-process)
8. [Environment Variables](#environment-variables)
9. [Dependencies](#dependencies)
10. [Usage Examples](#usage-examples)

---

## Overview & Architecture

Drilling engineering operations demand rapid retrieval of historical precedent when designing wells or mitigating downhole incidents (such as stuck pipe, severe lost circulation, wellbore kicks, or reactive shale degradation). The `search/` package indexes unstructured and semi-structured operational text extracted from drilling documents into a high-performance vector space.

### Key Capabilities

- **Dense Vector Search:** Fast L2 Euclidean distance vector similarity search using [FAISS (`IndexFlatL2`)](https://github.com/facebookresearch/faiss).
- **Lightweight Embedding Models:** Configurable sentence embeddings powered by [`sentence-transformers`](https://www.sbert.net/) (defaulting to the 384-dimensional `all-MiniLM-L6-v2` model).
- **Location & Well Scoping:** Pre-filtering and adaptive-window post-filtering enabling queries scoped to offset wells within a spatial radius (integrating with [`geo/map_view.py`](file:///d:/PROJECTS/well-sight/geo/map_view.py)).
- **Resilient Offline / Fallback Operation:** Automatic fallback to Jaccard token-overlap keyword search if transformer models cannot be downloaded or initialized in air-gapped environments.
- **Atomic Persistence:** Safe disk serialization for vector indices and aligned JSON metadata via atomic `.tmp` file swapping.

---

## Directory Structure

```text
search/
├── __init__.py         # Python package marker (empty)
├── embed.py            # Sentence-transformers loader and embedding generation
├── faiss_index.py      # FAISS vector store, search engine, and index builder
└── SEARCH.md           # Module documentation
```

### File Manifest

| File | Description | Lines | Key Exports |
| :--- | :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/search/__init__.py) | Package initialization marker. | 0 | — |
| [`embed.py`](file:///d:/PROJECTS/well-sight/search/embed.py) | Embedding model singleton and vector encoding helpers. | 36 | [`get_model`](file:///d:/PROJECTS/well-sight/search/embed.py#L12-L27), [`get_embedding`](file:///d:/PROJECTS/well-sight/search/embed.py#L29-L31), [`get_embeddings`](file:///d:/PROJECTS/well-sight/search/embed.py#L33-L35) |
| [`faiss_index.py`](file:///d:/PROJECTS/well-sight/search/faiss_index.py) | FAISS index management, semantic search, keyword fallback, and disk persistence. | 170 | [`FAISSIndex`](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L13-L116), [`build_index_from_structured`](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L119-L170) |

---

## Search Architecture Diagram

The diagram below illustrates the end-to-end flow from user query ingestion (via `/chat` or internal modules) to contextual result retrieval:

```mermaid
flowchart TD
    UserQuery["User Natural-Language Query"] --> CheckEngine{"Embedding Model<br/>Available?"}
    
    subgraph SemanticPath ["Semantic Vector Search"]
        CheckEngine -->|Yes| LoadModel["get_model()<br/>(SentenceTransformer)"]
        LoadModel --> GenEmb["get_embedding(query)<br/>384-d Vector"]
        GenEmb --> FAISSIndexSearch["FAISS IndexFlatL2.search(query_emb, search_k)"]
    end

    subgraph KeywordPath ["Fallback Token Search"]
        CheckEngine -->|No / RuntimeError| KW["keyword_search()"]
        KW --> Tokenize["Tokenize query & metadata text<br/>[a-z0-9]+ regex"]
        Tokenize --> Jaccard["Compute Jaccard Overlap<br/>|A ∩ B| / |A ∪ B|"]
        Jaccard --> RankKW["Rank by Distance = (1 - Overlap)"]
    end

    FAISSIndexSearch --> CheckFilter{"filter_well_ids<br/>provided?"}
    
    CheckFilter -->|No| TopK["Extract Top-k Results"]
    CheckFilter -->|Yes| PostFilter["Post-Filter: meta['well_id'] ∈ filter_well_ids"]
    
    PostFilter --> Satisfied{"len(results) >= k or<br/>search_k >= ntotal?"}
    Satisfied -->|No| DoubleK["search_k = min(search_k * 2, ntotal)"]
    DoubleK --> FAISSIndexSearch
    Satisfied -->|Yes| TopK

    RankKW --> TopK
    TopK --> Formatted["Return [{'distance': float, 'metadata': dict}]"]
```

---

## File Descriptions & API Reference

### `search/embed.py`

[`embed.py`](file:///d:/PROJECTS/well-sight/search/embed.py) encapsulates the sentence embedding model pipeline. It lazy-loads transformer weights upon first search or indexing invocation and handles offline environment configurations.

#### `get_model()`
[Source Reference](file:///d:/PROJECTS/well-sight/search/embed.py#L12-L27)

```python
@lru_cache(maxsize=1)
def get_model() -> SentenceTransformer
```

- **Description:** Lazy-loads the configured sentence transformer model as a thread-safe singleton using `@lru_cache(maxsize=1)`.
- **Environment Flags:**
  - Reads `EMBEDDING_MODEL` (defaults to `"all-MiniLM-L6-v2"`).
  - Inspects `HF_HUB_OFFLINE`. If set to `"1"`, `"true"`, or `"yes"`, sets `os.environ["HF_HUB_OFFLINE"] = "1"` to prevent unwanted outbound network calls.
  - Suppresses noisy third-party logging from `urllib3` and `transformers`.
- **Returns:** An instantiated `SentenceTransformer` object.
- **Raises:** `RuntimeError` if model weights cannot be located or loaded from local cache / HuggingFace Hub.

#### `get_embedding(text)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/embed.py#L29-L31)

```python
def get_embedding(text: str) -> np.ndarray
```

- **Parameters:**
  - `text` (*str*): Input text string.
- **Returns:** 1D NumPy array representing the embedding vector (length 384 for default `all-MiniLM-L6-v2`).

#### `get_embeddings(texts)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/embed.py#L33-L35)

```python
def get_embeddings(texts: list[str]) -> np.ndarray
```

- **Parameters:**
  - `texts` (*list[str]*): Batch of strings to encode.
- **Returns:** 2D NumPy array with shape `(len(texts), dim)`.

---

### `search/faiss_index.py`

[`faiss_index.py`](file:///d:/PROJECTS/well-sight/search/faiss_index.py) contains the vector database indexing abstraction, persistence functions, and structured document parser.

#### Storage Constants

- `INDEX_PATH`: Target binary vector file path (`data/faiss_index.bin`).
- `METADATA_PATH`: Target metadata payload path (`data/faiss_metadata.json`).

---

### `FAISSIndex` Class
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L13-L116)

The primary interface for index creation, insertion, semantic searching, and serialization.

#### `FAISSIndex.__init__(dim=384)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L14-L17)

```python
def __init__(self, dim: int = 384)
```

- **Parameters:**
  - `dim` (*int*): Embedding dimensionality (default: `384`).
- **Attributes:**
  - `self.dim`: Embedding vector dimension.
  - `self.index`: `faiss.IndexFlatL2` vector index.
  - `self.metadata`: List of dictionaries storing metadata mapped by FAISS internal integer IDs.

#### `FAISSIndex.add_texts(texts, metadatas)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L19-L26)

```python
def add_texts(self, texts: list[str], metadatas: list[dict]) -> None
```

- **Parameters:**
  - `texts` (*list[str]*): List of text chunks to embed.
  - `metadatas` (*list[dict]*): Aligned list of metadata objects.
- **Validation:** Verifies embedding count matches text count and vector dimension matches `self.dim`.
- **Action:** Encodes `texts` via [`get_embeddings`](file:///d:/PROJECTS/well-sight/search/embed.py#L33-L35), casts vectors to `float32`, appends to `self.index`, and extends `self.metadata`.

#### `FAISSIndex.search(query, k=5, filter_well_ids=None)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L28-L76)

```python
def search(
    self,
    query: str,
    k: int = 5,
    filter_well_ids: Optional[set[str] | list[str]] = None
) -> list[dict]
```

- **Parameters:**
  - `query` (*str*): Natural-language question or search phrase.
  - `k` (*int*): Number of results to return (default: `5`).
  - `filter_well_ids` (*Optional[set[str] | list[str]]*): Optional collection of allowed `well_id` identifiers.
- **Adaptive Widening Algorithm:**
  1. If `self.index.ntotal == 0`, returns `[]`.
  2. Embeds `query` using [`get_embedding`](file:///d:/PROJECTS/well-sight/search/embed.py#L29-L31). If model loading raises `RuntimeError`, automatically delegates to [`keyword_search`](#faissindexkeyword_searchquery-k5-filter_well_idsnone).
  3. Sets initial search window: `search_k = min(k * 4, self.index.ntotal)` when `filter_well_ids` is active, else `k`.
  4. Queries FAISS L2 index. Post-filters matches by `meta["well_id"] in filter_well_ids`.
  5. If fewer than `k` matching records are found and `search_k < ntotal`, doubles the search window (`search_k = min(search_k * 2, ntotal)`) and re-queries until `k` results are satisfied or all vectors are exhausted.
- **Returns:** List of matching result dictionaries:
  ```python
  [
      {
          "distance": 0.4128,
          "metadata": {
              "well_id": "WELL-001",
              "text": "Encountered high torque while drilling through reactive shale...",
              "source_type": "lessons_learned",
              "source_file": "WELL-001_EOWR.pdf",
              "source_pages": [14, 15],
              "source_label": "WELL-001 — WELL-001_EOWR.pdf, page(s) 14, 15"
          }
      }
  ]
  ```

#### `FAISSIndex.keyword_search(query, k=5, filter_well_ids=None)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L78-L89)

```python
def keyword_search(
    self,
    query: str,
    k: int = 5,
    filter_well_ids: Optional[set[str] | list[str]] = None
) -> list[dict]
```

- **Parameters:** Same signature as `search`.
- **Algorithm:**
  - Extracts alphanumeric lowercase tokens using regex `[a-z0-9]+`.
  - Calculates Jaccard token overlap between query tokens $Q$ and document tokens $D$:
    $$\text{Overlap}(Q, D) = \frac{|Q \cap D|}{|Q \cup D|}$$
  - Converts overlap to distance metric: $\text{distance} = 1.0 - \text{Overlap}$.
  - Sorts ascending by distance and returns top `k` candidates with non-zero overlap.

#### `FAISSIndex.save()`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L91-L99)

```python
def save(self) -> None
```

- **Persistence Strategy:** Writes vectors to `data/faiss_index.bin.tmp` via `faiss.write_index` and metadata to `data/faiss_metadata.json.tmp`. Performs atomic replacement via `os.replace` to prevent corrupted index states during concurrent reads or sudden termination.

#### `FAISSIndex.load()`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L101-L116)

```python
def load(self) -> bool
```

- **Returns:** `True` if both index and metadata files were found and loaded successfully; `False` otherwise.
- **Integrity Validation:** Ensures loaded vector dimension matches `self.dim` and `loaded_index.ntotal == len(metadata)`. Resets to an empty index if any integrity check fails.

---

### `build_index_from_structured(directory=None)`
[Source Reference](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L119-L170)

```python
def build_index_from_structured(directory: Optional[str] = None) -> int
```

- **Parameters:**
  - `directory` (*Optional[str]*): Path to folder containing structured JSON outputs (defaults to `data/structured/`).
- **Processing Logic:**
  1. Scans `directory` for all files ending with `_structured.json`.
  2. Extracts metadata headers: `well_id`, `source_filename`, `extraction_sources` (page numbers).
  3. Formats human-readable citation label: `f"{well_id} — {source_file}, page(s) {page_label}"`.
  4. Extracts and indexes:
     - `lessons_learned_text` $\rightarrow$ tagged as `source_type: "lessons_learned"`
     - Each entry in `drilling_events` $\rightarrow$ tagged as `source_type: "event_{event_type}"` (e.g., `event_kick`, `event_lost_circulation`, `event_stuck_pipe`)
  5. Adds all extracted text chunks and metadata objects to a new [`FAISSIndex`](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L13-L116), saves to disk, and returns the total number of indexed chunks.

---

## Location-Scoped Search

In drilling operations, lessons learned from wells hundreds of kilometers away in a different basin are often irrelevant or misleading due to differing lithology and pore-pressure regimes. The search module supports **geographically bounded retrieval** when integrated with the geospatial module and API.

### Workflow in `/chat` Endpoint

```mermaid
sequenceDiagram
    autonumber
    actor Engineer as Drilling Engineer
    participant API as FastAPI (/chat)
    participant Geo as geo/map_view.py
    participant FAISS as search/faiss_index.py
    participant LLM as LLM Client (LiteLLM)

    Engineer->>API: POST /chat {query, lat, lon, radius_km}
    API->>Geo: validate_location(lat, lon, radius_km)
    API->>Geo: get_nearby_well_ids(lat, lon, radius_km)
    Geo-->>API: filter_well_ids: {"WELL-101", "WELL-104"}
    
    API->>FAISS: search(query, k=3, filter_well_ids)
    Note over FAISS: Queries index with wider net (k*4)<br/>Post-filters by filter_well_ids<br/>Adapts search window if needed
    FAISS-->>API: Matching chunks with citations
    
    API->>LLM: Prompt with bounded context chunks
    LLM-->>API: Grounded drilling advisory
    API-->>Engineer: JSON {answer, sources, scope}
```

1. The client sends a query with optional coordinates: `lat`, `lon`, and `radius_km`.
2. [`validate_location`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L9-L15) checks coordinate sanity ($-90 \le \text{lat} \le 90$, $-180 \le \text{lon} \le 180$, $0 < \text{radius} \le 1000$).
3. [`get_nearby_well_ids`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L125-L130) queries Neo4j or calculates Haversine distances to determine all offset well IDs within the specified radius.
4. [`FAISSIndex.search`](file:///d:/PROJECTS/well-sight/search/faiss_index.py#L28-L76) executes semantic search filtering exclusively for chunks belonging to the identified offset wells.
5. The `/chat` endpoint injects the retrieved chunks into the LLM system prompt:
   ```text
   --- START CONTEXT FROM WELL-001 — WELL-001_EOWR.pdf, page(s) 12, 13 ---
   Lost circulation occurred at 2,450m in depleted sandstone. LCM pill cured losses.
   --- END CONTEXT ---
   ```

---

## Keyword Fallback Mechanism

In production environments, embedding models may fail to initialize due to:
- Offline / air-gapped rigs without cached HuggingFace models.
- Missing GPU/CPU deep learning runtime binaries.
- Resource-constrained edge devices.

The search module handles this gracefully:

```python
try:
    query_emb = get_embedding(query)
except RuntimeError:
    return self.keyword_search(query, k=k, filter_well_ids=filter_well_ids)
```

### Keyword Search Characteristics

- **Zero Heavy Dependencies:** Uses Python's built-in `re` module for alphanumeric tokenization.
- **Case-Insensitive Jaccard Scoring:**
  ```python
  query_tokens = set(re.findall(r"[a-z0-9]+", query.casefold()))
  text_tokens  = set(re.findall(r"[a-z0-9]+", str(meta.get("text", "")).casefold()))
  overlap = len(query_tokens & text_tokens) / len(query_tokens | text_tokens)
  ```
- **Consistent Distance Metric:** Maps similarity to distance ($1.0 - \text{overlap}$) so downstream consumers receive a standardized schema regardless of whether semantic or keyword matching was used.

---

## Index Building Process

The index is constructed automatically during pipeline document ingestion or via administrative batch scripts:

```mermaid
flowchart LR
    Doc[Ingested Document] --> Parser[Ingestion Router]
    Parser --> LLMExtract[LLM Extraction]
    LLMExtract --> JSONFile["data/structured/*_structured.json"]
    
    subgraph BuildPipeline ["build_index_from_structured()"]
        JSONFile --> ReadJSON[Parse structured JSON]
        ReadJSON --> ExtractLessons[Extract lessons_learned_text]
        ReadJSON --> ExtractEvents[Extract drilling_events descriptions]
        ExtractLessons --> BatchEmbed[Batch get_embeddings()]
        ExtractEvents --> BatchEmbed
        BatchEmbed --> AddIndex["FAISSIndex.add_texts()"]
        AddIndex --> AtomicSave["FAISSIndex.save()"]
    end
    
    AtomicSave --> BinFile[("data/faiss_index.bin")]
    AtomicSave --> MetaFile[("data/faiss_metadata.json")]
```

### Chunks Indexed per Document

1. **`lessons_learned_text`:** High-level summary of drilling recommendations, NPT mitigations, and casing/mud weight notes.
2. **`drilling_events[].description`:** Granular incident narratives for kicks, losses, pack-offs, stuck pipe, equipment failures, and well control situations.

---

## Environment Variables

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `EMBEDDING_MODEL` | `str` | `"all-MiniLM-L6-v2"` | HuggingFace model repo ID or local directory path for sentence embeddings. |
| `HF_HUB_OFFLINE` | `str` / `bool` | `"0"` | Set to `"1"`, `"true"`, or `"yes"` to enforce local-only model loading without contacting HuggingFace Hub. |

---

## Dependencies

The `search/` module relies on the following core Python libraries:

```text
faiss-cpu>=1.7.4          # Efficient vector indexing and L2 similarity search
sentence-transformers>=2.2.2  # Transformer-based dense text embedding generation
numpy>=1.24.0             # Array formatting and float32 vector buffers
```

> [!NOTE]
> For GPU-enabled server deployments, `faiss-gpu` can be installed in place of `faiss-cpu` without requiring any code modifications.

---

## Usage Examples

### 1. Standalone Semantic Search

```python
from search.faiss_index import FAISSIndex

index = FAISSIndex()
if index.load():
    results = index.search("stuck pipe in reactive shale", k=3)
    for res in results:
        print(f"Distance: {res['distance']:.4f}")
        print(f"Source:   {res['metadata']['source_label']}")
        print(f"Content:  {res['metadata']['text']}\n")
```

### 2. Location-Filtered Search

```python
from search.faiss_index import FAISSIndex
from geo.map_view import get_nearby_well_ids

# 1. Identify offset wells within 15 km of target drilling coordinates
nearby_ids = get_nearby_well_ids(target_lat=28.5383, target_lon=-91.1234, radius_km=15.0)

# 2. Search FAISS index restricted to those well IDs
index = FAISSIndex()
index.load()
offset_results = index.search(
    query="lost circulation while drilling through sand",
    k=5,
    filter_well_ids=nearby_ids
)
```

### 3. Rebuilding the Vector Index

```python
from search.faiss_index import build_index_from_structured

num_chunks = build_index_from_structured("data/structured")
print(f"Successfully indexed {num_chunks} text chunks into FAISS.")
```
