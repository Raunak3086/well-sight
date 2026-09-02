# Extraction Module (`extraction/`)

The `extraction/` module is responsible for transforming raw, unstructured text and tables extracted during ingestion into standardized, strongly-typed structured JSON documents. It leverages Large Language Models (LLMs) via OpenAI or Ollama function/tool calling, enforces strict JSON Schema validation, processes long documents using parallel sliding-window chunking, and aggregates chunk-level extractions into unified well records.

---

## Table of Contents

1. [Pipeline Overview](#pipeline-overview)
2. [Directory Structure](#directory-structure)
3. [Schema Definition (`schema.json`)](#schema-definition-schemajson)
   - [Root Fields](#root-fields)
   - [Nested Complex Objects](#nested-complex-objects)
4. [LLM Extraction Flow](#llm-extraction-flow)
5. [Chunking & Concurrency Strategy](#chunking--concurrency-strategy)
6. [Core Functions & Logic](#core-functions--logic)
   - [`extract_structured_data`](#extract_structured_data)
   - [`merge_extractions`](#merge_extractions)
   - [`process_raw_json`](#process_raw_json)
7. [Environment Variables & Configuration](#environment-variables--configuration)
8. [Error Handling & Retry Mechanics](#error-handling--retry-mechanics)
9. [Example Usage](#example-usage)

---

## Pipeline Overview

Well engineering reports (e.g., End of Well Reports, Daily Drilling Reports) contain critical tabular and unstructured domain data such as casing depths, formation tops, mud weights, non-productive time (NPT), and operational incidents.

The extraction pipeline operates in the following stages:

```
Raw Ingestion JSON (data/raw/*.json)
               │
               ▼
   Page & Table Assembly + Page Offset Tracking
               │
               ▼
   Sliding-Window Text Chunking (LLM_CHUNK_SIZE, LLM_CHUNK_OVERLAP)
               │
               ▼
   Parallel LLM Extraction (ThreadPoolExecutor, Tool/Function Calling)
               │
               ▼
   Output Sanitization & JSON Schema Validation (jsonschema)
               │
        ┌──────┴──────┐
     [Valid]      [Invalid] ───► Retry with Error Feedback in Prompt (max_retries)
        │
        ▼
   Chunk-Level Aggregation & Deduplication (merge_extractions)
               │
               ▼
Structured Output JSON (data/structured/{doc_id}_structured.json)
```

---

## Directory Structure

```
extraction/
├── [__init__.py](file:///d:/PROJECTS/well-sight/extraction/__init__.py)        # Package initialization
├── [llm_extract.py](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py)    # LLM extraction, chunking, concurrency, and merging logic
├── [schema.json](file:///d:/PROJECTS/well-sight/extraction/schema.json)       # JSON Schema enforcing well domain entities
└── [EXTRACTION.md](file:///d:/PROJECTS/well-sight/extraction/EXTRACTION.md)     # Technical documentation for extraction module
```

### Module Files

| File | Role & Responsibility |
| :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/extraction/__init__.py) | Package initialization marker. |
| [`schema.json`](file:///d:/PROJECTS/well-sight/extraction/schema.json) | JSON Schema standard defining all valid well metadata, casing, formation, and drilling event fields. |
| [`llm_extract.py`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py) | Implementation of prompt engineering, tool calling, schema validation, chunking, thread pooling, and record deduplication. |

---

## Schema Definition (`schema.json`)

The target data structure is validated against [`schema.json`](file:///d:/PROJECTS/well-sight/extraction/schema.json) using Python's `jsonschema` library.

### Root Fields

| Field Name | Type | Required | Description | Constraints / Enums |
| :--- | :--- | :---: | :--- | :--- |
| `well_id` | `string` | **Yes** | Unique identifier for the well or document | Defaults to `unknown` or `doc_id` if missing |
| `well_name` | `string` | No | Full name or designation of the well | — |
| `field_name` | `string` | No | Oil/gas field or block name | — |
| `latitude` | `number` | No | Surface latitude in decimal degrees | Cast from string if numeric |
| `longitude` | `number` | No | Surface longitude in decimal degrees | Cast from string if numeric |
| `spud_date` | `string` | No | Date drilling commenced | ISO date format (`YYYY-MM-DD`) |
| `total_depth_m` | `number` | No | Total measured depth in meters | — |
| `wellbore_trajectory`| `string` | No | Trajectory profile | `"vertical"`, `"directional"`, `"horizontal"`, `"ERD"` |
| `rig_type` | `string` | No | Rig type used | e.g., `"land rig"`, `"jack-up"`, `"semi-sub"` |
| `pore_pressure_ppg` | `number` | No | Estimated pore pressure at total depth | In pounds per gallon (ppg) |
| `fracture_gradient_ppg`| `number`| No | Estimated fracture gradient | In pounds per gallon (ppg) |
| `formations` | `array[object]`| No | Geological formations traversed | Array of formation objects |
| `drilling_events` | `array[object]`| No | Operational events, kicks, and NPT incidents | Array of event objects |
| `casing_program` | `array[object]`| No | Casing strings and setting depths | Array of casing objects |
| `equipment` | `array[string]`| No | List of tools/equipment mentioned | Array of string descriptors |
| `lessons_learned_text` | `string`| No | Operational learnings and recommendations | Free text summary |

---

### Nested Complex Objects

#### 1. Formations (`formations[]`)

Represents geological horizons penetrated during drilling.

* **Required sub-fields:** `name`, `top_depth_m`

| Property | Type | Description |
| :--- | :--- | :--- |
| `name` | `string` | Formation name (e.g., `"Heimdal"`, `"Balder"`, `"Tor"`) |
| `top_depth_m` | `number` | Measured depth of formation top (m) |
| `base_depth_m` | `number` | Measured depth of formation base (m) |
| `lithology` | `string` | Predominant lithology (e.g., `"Sandstone"`, `"Shale"`, `"Limestone"`) |

#### 2. Drilling Events (`drilling_events[]`)

Captures operational anomalies, hazardous well control incidents, and non-productive time (NPT).

* **Required sub-fields:** `depth_m`, `event_type`

| Property | Type | Description | Constraints / Enums |
| :--- | :--- | :--- | :--- |
| `depth_m` | `number` | Depth at which the event occurred | Measured depth (m) |
| `event_type` | `string` | Standardized categorization | `"kick"`, `"loss_circulation"`, `"stuck_pipe"`, `"blowout"`, `"NPT"`, `"other"` |
| `description` | `string` | Detailed narrative of the event | Context, triggers, and actions |
| `mud_weight_ppg` | `number` | Active mud weight at event time | In pounds per gallon (ppg) |
| `npt_hours` | `number` | Non-productive time incurred | Duration in hours |
| `severity` | `string` | Impact severity classification | `"minor"`, `"moderate"`, `"severe"` |

#### 3. Casing Program (`casing_program[]`)

Captures the casing design and installed strings.

* **Required sub-fields:** `casing_type`

| Property | Type | Description |
| :--- | :--- | :--- |
| `casing_type` | `string` | Type of casing string (e.g., `"conductor"`, `"surface"`, `"intermediate"`, `"production"`, `"liner"`) |
| `setting_depth_m` | `number` | Shoe setting depth in meters |
| `size_inches` | `number` | Outer diameter in inches (e.g., `13.375`, `9.625`, `7.0`) |

---

## LLM Extraction Flow

The extraction module employs tool calling (`extract_well_data`) to instruct the LLM to structure extracted data strictly according to [`schema.json`](file:///d:/PROJECTS/well-sight/extraction/schema.json).

```mermaid
sequenceDiagram
    autonumber
    participant Process as process_raw_json
    participant Worker as ThreadPool Worker
    participant LLMExtract as extract_structured_data
    participant LLM as LLM (OpenAI / Ollama)
    participant Validator as JSON & Schema Validator
    participant Merger as merge_extractions

    Process->>Process: Load raw ingestion JSON & build page offsets
    Process->>Process: Generate overlapping text chunks
    Process->>Worker: Dispatch chunks to ThreadPoolExecutor
    Worker->>LLMExtract: Invoke extract_structured_data(chunk)

    loop Retry Loop (Attempt 1 to max_retries + 1)
        LLMExtract->>LLM: chat.completions.create(tools=[extract_well_data])
        LLM-->>LLMExtract: tool_calls argument OR content JSON
        LLMExtract->>LLMExtract: Clean empty strings, "N/A", "NULL" & cast coordinates
        LLMExtract->>Validator: jsonschema.validate(extracted_json, WELL_SCHEMA)
        
        alt Validation Succeeded
            Validator-->>LLMExtract: Valid instance
            LLMExtract-->>Worker: Return cleaned JSON object
        else JSON or Schema Validation Failed
            Validator-->>LLMExtract: ValidationError
            LLMExtract->>LLMExtract: Append error details to prompt for next attempt
        end
    end

    Worker-->>Process: Chunk extraction results + _source_pages
    Process->>Merger: merge_extractions(results_list)
    Merger->>Merger: Deduplicate formations & events, merge lessons learned
    Merger-->>Process: Final consolidated well record
    Process->>Process: Save to data/structured/{doc_id}_structured.json
```

---

## Chunking & Concurrency Strategy

Large drilling reports often exceed the context window or token output density required for extraction precision. The pipeline applies a sliding window chunking mechanism over the combined raw text and embedded page tables.

```
Full Document Text:
├─────────────────── Chunk 0 (0 .. 12,000) ───────────────────┤
                    ├─ Overlap (500) ─┤
                                      ├─────────────────── Chunk 1 (11,500 .. 23,500) ───────────────────┤
                                                          ├─ Overlap (500) ─┤
                                                                            ├─────────────────── Chunk 2 ───────┤
```

### 1. Document Assembly & Page Offset Mapping
Before chunking, pages and tables are concatenated in order with markers:
- Page header: `\n--- Page {page_num} ---\n`
- Page text: `page['raw_text']`
- Table rows: Pipe-delimited strings (`" | ".join(...)`)
- Offsets `(start_char, end_char, page_num)` are recorded for each page to preserve source provenance.

### 2. Sliding Window Chunking
- **Step Size:** `chunk_size - overlap` (e.g., `12000 - 500 = 11500` characters).
- **Source Page Tracking:** Each chunk computes all page numbers overlapping its character span `[i, i + chunk_size]`. These are later stored under `extraction_sources`.

### 3. Concurrency via ThreadPoolExecutor
Chunks are processed concurrently using Python's `concurrent.futures.ThreadPoolExecutor`:
- Worker count is controlled by `LLM_MAX_WORKERS` (default: `3`).
- Extraction tasks run concurrently against the configured LLM endpoint (`OpenAI` or `Ollama`), significantly cutting extraction time on multi-page PDF documents.

---

## Core Functions & Logic

### `extract_structured_data`
Location: [`llm_extract.py:L13-L118`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py#L13-L118)

```python
def extract_structured_data(raw_text: str, max_retries: int = 3) -> dict | None
```

- **Input:** Raw text chunk.
- **Prompt:** Instructs the LLM as an expert drilling engineer to extract well information conforming to [`schema.json`](file:///d:/PROJECTS/well-sight/extraction/schema.json).
- **Tool Calling:** Uses `tool_choice={"type": "function", "function": {"name": "extract_well_data"}}`.
- **Parsing Fallback:** If `tool_calls` is not returned, falls back to parsing JSON substring bounded by first `{` and last `}` from `message.content`.
- **Sanitization:**
  - Recursively removes empty dictionaries, empty strings, `None`, and placeholders like `"N/A"`, `"NULL"`, `"NONE"`.
  - Casts string coordinates (`latitude`, `longitude`) to `float`.
  - Ensures a default `well_id = "unknown"` is present if omitted.
- **Validation:** Executes `jsonschema.validate(instance=extracted_json, schema=WELL_SCHEMA)`.
- **Retry Mechanism:** Appends specific validation error messages to the prompt for self-correction up to `max_retries`.

---

### `merge_extractions`
Location: [`llm_extract.py:L120-L188`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py#L120-L188)

```python
def merge_extractions(results_list: list[dict]) -> dict | None
```

Combines structured dictionaries extracted across multiple chunks into a unified document record:

1. **Drilling Events Deduplication:**
   - Key: `(event_type, depth_m)`
   - Ensures duplicate events reported across overlapping chunks are merged without redundancy.
2. **Formations Deduplication:**
   - Key: `(name, top_depth_m)`
   - Prevents identical formation tops from appearing multiple times.
3. **Lessons Learned Aggregation:**
   - Accumulates unique lesson strings across chunks and joins them using newline separators (`\n`).
4. **Metadata Backfill:**
   - Scalar fields (`well_id`, `well_name`, `field_name`, `latitude`, `longitude`) take the first non-empty value found across all chunks.
5. **Source Provenance:**
   - Collects distinct page numbers into `extraction_sources`.

---

### `process_raw_json`
Location: [`llm_extract.py:L190-L261`](file:///d:/PROJECTS/well-sight/extraction/llm_extract.py#L190-L261)

```python
def process_raw_json(raw_json_path: str, output_dir: str = "data/structured") -> dict | None
```

- **Input:** File path to raw JSON generated by ingestion (containing `doc_id`, `pages`, `tables`, `source_filename`).
- **Processing:** Assembles text, chunks with page mapping, executes parallel extraction, merges results.
- **Output:** Writes formatted structured JSON to `{output_dir}/{doc_id}_structured.json`.

---

## Environment Variables & Configuration

The extraction pipeline is configured via environment variables (loaded from `.env` or system environment):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `LLM_CHUNK_SIZE` | `12000` | Maximum character length of each extraction text chunk. |
| `LLM_CHUNK_OVERLAP` | `500` | Overlapping character count between adjacent chunks. |
| `LLM_MAX_WORKERS` | `3` | Maximum concurrent worker threads for LLM calls (`ThreadPoolExecutor`). |
| `LLM_PROVIDER` | `ollama` | LLM backend provider (`"openai"` or `"ollama"`). |
| `OPENAI_API_KEY` | — | API key for OpenAI (required if `LLM_PROVIDER=openai`). |
| `OPENAI_MODEL` | `gpt-4o-mini` | Target OpenAI model name. |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | Base URL for Ollama's OpenAI-compatible API endpoint. |
| `OLLAMA_MODEL` | `llama3.1` | Target Ollama model tag. |

> [!NOTE]
> `LLM_CHUNK_SIZE` must be strictly greater than `LLM_CHUNK_OVERLAP`, otherwise `process_raw_json` raises a `ValueError`.

---

## Error Handling & Retry Mechanics

The extraction module incorporates resilient failure handling at multiple levels:

```
┌─────────────────────────────────────────────────────────────┐
│                       Error Handling                        │
├───────────────────────────────┬─────────────────────────────┤
│ Issue Encountered             │ Resolution Strategy         │
├───────────────────────────────┼─────────────────────────────┤
│ Model emits plain text JSON   │ Fallback regex `{...}` parser│
├───────────────────────────────┼─────────────────────────────┤
│ Empty or null strings ("N/A") │ Recursive cleanup pass      │
├───────────────────────────────┼─────────────────────────────┤
│ String formatted coordinates  │ Safe float casting / prune  │
├───────────────────────────────┼─────────────────────────────┤
│ Malformed JSON syntax         │ Retry + feedback in prompt  │
├───────────────────────────────┼─────────────────────────────┤
│ Schema validation failure     │ Retry + jsonschema error    │
├───────────────────────────────┼─────────────────────────────┤
│ Missing well_id               │ Fallback to doc_id/unknown  │
└───────────────────────────────┴─────────────────────────────┘
```

> [!TIP]
> When `jsonschema.exceptions.ValidationError` occurs, the exact validation message (e.g., `'vertical' is not one of ['vertical', 'directional', 'horizontal', 'ERD']`) is appended to the prompt for the subsequent attempt. This allows the model to correct its output without human intervention.

---

## Example Usage

### Running Extraction on an Ingested File

```python
from extraction.llm_extract import process_raw_json

# Process an ingested well report JSON
raw_file = "data/raw/NO_15_9_F_11_raw.json"
structured_result = process_raw_json(raw_file, output_dir="data/structured")

if structured_result:
    print(f"Extracted Well: {structured_result.get('well_name')}")
    print(f"Total Depth: {structured_result.get('total_depth_m')} m")
    print(f"Drilling Events Found: {len(structured_result.get('drilling_events', []))}")
```

### Sample Structured Output (`NO_15_9_F_11_structured.json`)

```json
{
  "well_id": "NO_15_9_F_11",
  "well_name": "15/9-F-11",
  "field_name": "Volve",
  "latitude": 58.441944,
  "longitude": 1.889722,
  "spud_date": "2013-05-12",
  "total_depth_m": 3750.0,
  "wellbore_trajectory": "horizontal",
  "rig_type": "jack-up",
  "formations": [
    {
      "name": "Hordaland Group",
      "top_depth_m": 1200.0,
      "base_depth_m": 1850.0,
      "lithology": "Claystone"
    }
  ],
  "drilling_events": [
    {
      "depth_m": 2450.0,
      "event_type": "loss_circulation",
      "description": "Total losses observed while drilling through fractured limestone.",
      "mud_weight_ppg": 11.8,
      "npt_hours": 14.5,
      "severity": "moderate"
    }
  ],
  "casing_program": [
    {
      "casing_type": "intermediate",
      "setting_depth_m": 2200.0,
      "size_inches": 9.625
    }
  ],
  "equipment": [
    "Rotary Steerable System (RSS)",
    "MWD / LWD"
  ],
  "lessons_learned_text": "Ensure LCM is mixed prior to penetrating fractured limestone sections in this block.",
  "extraction_sources": [1, 2, 3, 5, 8],
  "source_filename": "15_9-F-11_End_of_Well_Report.pdf"
}
```
