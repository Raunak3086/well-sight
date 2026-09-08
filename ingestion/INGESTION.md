# Ingestion Module (`ingestion/`)

The `ingestion` package handles file ingestion, modality detection, and raw content extraction for the **Well-Sight** drilling intelligence platform. It processes heterogeneous incoming data sources—including native digital PDFs, scanned/rasterized PDF reports, and structured CSV tabular files—and normalizes them into structured intermediate JSON artifacts for downstream LLM extraction and vector indexing.

---

## 1. Pipeline Overview

The ingestion pipeline acts as the front door for all unstructured and semi-structured documents ingested into Well-Sight:

1. **Input Ingestion**: Accepts arbitrary PDF and CSV files from file paths.
2. **Smart Modality Detection**: Evaluates file extensions and inspects character density to determine whether a PDF contains digital text or rasterized scans.
3. **Dedicated Extractor Dispatch**:
   - **Digital PDFs**: Extracted using `pdfplumber` for high-fidelity text and table extraction.
   - **Scanned PDFs**: Converted into images via `pdf2image` and processed with `PaddleOCR`.
   - **CSV Tabular Data**: Processed using `pandas` with batched 100-row chunking and global summary generation.
4. **Intermediate JSON Persistence**: Serializes extracted page payloads to `{output_dir}/{doc_id}_raw.json`.

---

## 2. Directory Structure

```text
ingestion/
├── __init__.py           # Package initialization
├── router.py             # Smart document routing and pipeline entrypoint
├── extract_pdf.py        # Digital PDF text and table extraction (pdfplumber)
├── extract_ocr.py        # Scanned PDF OCR extraction (PaddleOCR + pdf2image)
└── extract_csv.py        # Batched CSV extraction and summary generation (pandas)
```

---

## 3. Smart Routing Architecture

The routing logic in `router.py` dynamically selects the appropriate extractor based on document type and text density heuristics.

```mermaid
flowchart TD
    A["Incoming Document (file_path)"] --> B{"Check Extension"}
    
    B -->|".csv"| C["CSV Extractor (extract_csv.py)"]
    B -->|".pdf"| D["Sample First 3 Pages (pdfplumber)"]
    B -->|Other| E["Raise ValueError (Unsupported Type)"]
    
    D --> F{"Total Text Length > 100 chars?"}
    
    F -->|"Yes (Digital PDF)"| G["Digital Extractor (extract_pdf.py)"]
    F -->|"No (Scanned / Raster)"| H["OCR Extractor (extract_ocr.py)"]
    
    C --> I["Page List (csv_summary + csv chunks)"]
    G --> J["Page List (digital text + tables)"]
    H --> K["Page List (OCR lines)"]
    
    I --> L["Assemble Result Object"]
    J --> L
    K --> L
    
    L --> M["Serialize to {output_dir}/{doc_id}_raw.json"]
    M --> N["Return Extraction Result"]
```

---

## 4. Module & Function Reference

### `router.py`

Handles high-level routing, heuristic classification, and file output serialization.

#### `process_document(file_path, output_dir="data/structured")`

- **Parameters**:
  - `file_path` (*str | Path*): Path to the target document.
  - `output_dir` (*str*, optional): Target directory for serialized JSON results. Defaults to `"data/structured"`.
- **Returns**: `dict | None`: Extracted document dictionary containing `doc_id`, `source_filename`, and `pages`. Returns `None` if the document contains no pages.
- **Exceptions Raised**:
  - `FileNotFoundError`: If `file_path` does not exist.
  - `ValueError`: If the file extension is not `.pdf` or `.csv`.
  - `RuntimeError`: If extraction yields no content or a processing failure occurs.
- **Routing Heuristics**:
  - `.csv` files are directly routed to `extract_csv_data`.
  - `.pdf` files are opened with `pdfplumber` to inspect the first $\min(3, N)$ pages. If the aggregate extracted text across sample pages exceeds 100 characters, it is routed to `extract_pdf_data` (digital). Otherwise, it is routed to `extract_ocr_data` (scanned).

---

### `extract_pdf.py`

Extracts text and table structures from digital/searchable PDF documents.

#### `extract_pdf_data(pdf_path)`

- **Parameters**:
  - `pdf_path` (*str | Path*): Path to the digital PDF.
- **Returns**: `list[dict]`: List of page dictionaries with `page_num`, `raw_text`, `tables`, and `source="digital"`.
- **Mechanism**:
  - Iterates over `pdf.pages` using `pdfplumber`.
  - Extracts raw page text via `page.extract_text()`.
  - Extracts structured tables via `page.extract_tables()`.

---

### `extract_ocr.py`

Performs optical character recognition on scanned or image-based PDF documents.

#### `get_ocr_instance()`

- **Returns**: `PaddleOCR`: A singleton instance of `PaddleOCR` configured with `use_angle_cls=True`, `lang='en'`, and `show_log=False`. Lazy-loaded on first invocation to reduce cold start overhead.

#### `extract_ocr_data(pdf_path)`

- **Parameters**:
  - `pdf_path` (*str | Path*): Path to the scanned PDF.
- **Returns**: `list[dict]`: List of page dictionaries with `page_num`, `raw_text`, `tables=[]`, and `source="ocr"`.
- **Mechanism**:
  - Converts PDF pages into temporary JPEG image files using `pdf2image.convert_from_path()`.
  - Executes PaddleOCR on each temporary image with orientation angle classification (`cls=True`).
  - Concatenates detected text lines and cleans up temporary files in a `finally` block.
- **Exceptions Raised**:
  - `RuntimeError`: If `pdf2image` / Poppler is not installed or if OCR execution fails.

---

### `extract_csv.py`

Batches large tabular datasets into chunked virtual pages and prepends a dataset summary page.

#### `extract_csv_data(csv_path, chunk_size=100)`

- **Parameters**:
  - `csv_path` (*str | Path*): Path to the CSV file.
  - `chunk_size` (*int*, optional): Number of rows per chunk page. Defaults to `100`. Must be $\ge 1$.
- **Returns**: `list[dict]`: List of page dictionaries including:
  - **Page 0 (`csv_summary`)**: Dataset dimensions, column names, and numeric statistical summaries (`describe()`).
  - **Pages 1..N (`csv`)**: Formatted row blocks with 1-based line provenance (`row_start`, `row_end`).
- **Mechanism**:
  - Attempts loading with `utf-8-sig` encoding, falling back to `latin-1` on decode failure.
  - Constructs Page 0 summary containing metadata and summary statistics for numeric columns.
  - Slices DataFrame into `chunk_size` partitions and formats them as plain-text tables (`to_string(index=False)`).
- **Exceptions Raised**:
  - `ValueError`: If `chunk_size < 1`.
  - `RuntimeError`: If CSV parsing fails.

---

## 5. Output Data Schema

All extractors produce standardized page dictionaries contained within a root document envelope.

### Document Envelope Schema

```json
{
  "doc_id": "well_101_daily_report",
  "source_filename": "well_101_daily_report.pdf",
  "pages": [
    {
      "page_num": 1,
      "raw_text": "...",
      "tables": [],
      "source": "digital"
    }
  ]
}
```

### Page Dictionary Fields by Modality

| Field | Type | Description | Modalities Present |
| :--- | :--- | :--- | :--- |
| `page_num` | `int` | 1-based page index (Page `0` reserved for CSV summaries) | All |
| `raw_text` | `str` | Extracted text content or formatted table string | All |
| `tables` | `list[list[list[str]]]` | Extracted table grids (rows $\times$ columns) | `extract_pdf.py` (empty list `[]` for OCR & CSV) |
| `source` | `str` | Extraction modality identifier (`"digital"`, `"ocr"`, `"csv"`, `"csv_summary"`) | All |
| `row_start` | `int | None` | Starting CSV row index in source file (1-based, accounts for header) | `extract_csv.py` only |
| `row_end` | `int | None` | Ending CSV row index in source file (1-based, inclusive) | `extract_csv.py` only |

---

## 6. CSV Chunking Strategy (FIX #11)

### The Row-Explosion Problem
Naive tabular ingestion maps 1 CSV row to 1 virtual document page. For industrial drilling datasets containing $100{,}000+$ rows (e.g., high-frequency sensor streams, casing tallies, or drilling parameter logs):
- A 100k-row CSV generated **100,000 individual page objects** (~14 MB raw JSON).
- Massive page arrays caused severe memory overhead, serialization bottlenecks, and made LLM-based entity extraction impractical due to token context limits and rate constraints.

### The Chunking Solution
`extract_csv.py` batches rows into chunks of **100 rows per page** (`chunk_size=100`):
1. **Size Reduction**: Reduces a 100k-row file from 100,000 pages to **~1,000 pages (~140 KB raw JSON)**—a ~99% reduction in structural metadata overhead.
2. **Statistical Summary Page (Page 0)**:
   - Prepend a summary page with column names, data types, row counts, and summary statistics (`count`, `mean`, `std`, `min`, `25%`, `50%`, `75%`, `max`).
   - Downstream LLM extraction pipelines inspecting only the initial character window (e.g., first ~15k characters) immediately gain holistic context over the entire dataset's schema and distributions.
3. **Exact Row Provenance**:
   - Each chunk records `row_start` and `row_end` pointing to the exact 1-based line numbers in the source CSV file (accounting for the header line).
   - Downstream citations and anomaly flags can map extracted insights directly back to exact line ranges in the raw source file.

---

## 7. Dependencies & System Requirements

### Python Packages

- `pdfplumber` ($\ge 0.10.0$): Digital PDF layout parsing and table extraction.
- `paddleocr` ($\ge 2.7.0$): Text detection, direction classification, and OCR recognition.
- `paddlepaddle` / `paddlepaddle-gpu`: Deep learning engine powering PaddleOCR models.
- `pdf2image` ($\ge 1.16.0$): Rasterizes PDF pages into PIL Images.
- `pandas` ($\ge 2.0.0$): Tabular parsing, summary statistics, and chunk slicing.

### System-Level Dependencies

- **Poppler**: Required by `pdf2image` to render PDF pages into images.
  - **Linux (Ubuntu/Debian)**: `sudo apt-get install -y poppler-utils`
  - **macOS**: `brew install poppler`
  - **Windows**: Download Poppler for Windows and ensure the `bin/` directory is added to system `PATH`.
