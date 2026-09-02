# Tests Module

Unit test suite for the eRTMAC-NWIS platform.

## Directory Structure

```
tests/
├── test_graph_geo.py      # Graph and geospatial module tests
├── test_ingestion.py      # Document ingestion pipeline tests
└── test_search.py         # FAISS semantic search tests
```

---

## Test Files

### `test_graph_geo.py`

Tests for the `geo/` and `graph/` modules. Uses `unittest.TestCase`.

| Test Method | Description |
|---|---|
| `test_invalid_coordinates_are_not_written_as_zero` | Verifies `_coordinate()` returns `None` for `None` and non-numeric inputs instead of defaulting to `0`. Validates that valid string coordinates like `"27.5"` are correctly parsed to `float`. |
| `test_radius_filter_is_applied_even_after_database_query` | Tests `_filter_by_radius()` correctly filters wells by distance, removes wells with `None` coordinates, and sorts by proximity. Also verifies `haversine(0, 0, 0, 0) == 0.0`. |
| `test_location_and_edge_validation` | Tests `validate_location()` accepts valid inputs and raises `ValueError` for invalid latitude (91°) and zero radius. Tests `compute_offset_edges()` raises `ValueError` for zero threshold. |

**Imports tested:** `geo.map_view._filter_by_radius`, `geo.map_view.validate_location`, `graph.loader._coordinate`, `graph.offset_edges.compute_offset_edges`, `graph.offset_edges.haversine`

---

### `test_ingestion.py`

Tests for the document ingestion pipeline. Uses `unittest.TestCase` with `tempfile`.

| Test Method | Description |
|---|---|
| `test_csv_chunks_include_summary_and_row_provenance` | Creates a temporary 2-row CSV file, extracts with `chunk_size=1`. Verifies: page 0 has `source="csv_summary"`, page 1 has `row_start=2`, page 2 has `row_end=3` (1-based row provenance). |
| `test_router_rejects_missing_and_unsupported_files` | Tests `process_document()` raises `FileNotFoundError` for non-existent files and `ValueError` for unsupported `.txt` files. |
| `test_merge_preserves_schema_field_and_source_pages` | Tests `merge_extractions()` concatenates `lessons_learned_text` across multiple extraction results with newline separator, and aggregates `_source_pages` into `extraction_sources`. |

**Imports tested:** `extraction.llm_extract.merge_extractions`, `ingestion.extract_csv.extract_csv_data`, `ingestion.router.process_document`

---

### `test_search.py`

Tests for the FAISS semantic search module. Uses `unittest.TestCase`.

| Test Method | Description |
|---|---|
| `test_keyword_fallback_is_ranked_and_filterable` | Creates a `FAISSIndex` with manually set metadata (no embeddings). Tests `keyword_search()` ranks results by token overlap (query "lost circulation" matches well W1 over W2). Verifies `filter_well_ids` exclusion works. |
| `test_empty_search_is_safe` | Tests that calling `search()` on an empty `FAISSIndex` returns `[]` without errors. |

**Imports tested:** `search.faiss_index.FAISSIndex`

---

## How to Run

```bash
# Using pytest
python -m pytest tests/ -v

# Using unittest
python -m unittest discover tests -v

# Run a specific test file
python -m pytest tests/test_ingestion.py -v

# Run a specific test method
python -m pytest tests/test_search.py::SearchTests::test_empty_search_is_safe -v
```

---

## Coverage Summary

| Module | Tested | Key Areas Covered |
|---|---|---|
| `geo/map_view.py` | ✅ | Coordinate validation, radius filtering, location validation |
| `graph/loader.py` | ✅ | Coordinate parsing (`_coordinate`) |
| `graph/offset_edges.py` | ✅ | Haversine distance, edge threshold validation |
| `ingestion/extract_csv.py` | ✅ | CSV chunking, summary page, row provenance |
| `ingestion/router.py` | ✅ | File validation, unsupported format rejection |
| `extraction/llm_extract.py` | ✅ | Multi-chunk merge, lessons learned concatenation |
| `search/faiss_index.py` | ✅ | Keyword fallback, empty index safety, well ID filtering |
| `api/main.py` | ❌ | Not unit tested (test via manual API calls) |
| `ml/` | ❌ | Not unit tested (validated via training metrics) |
| `realtime/` | ❌ | Not unit tested (test via simulator endpoints) |
| `reports/` | ❌ | Not unit tested |

> **Note:** The test suite focuses on core data pipeline integrity — coordinate handling, document parsing, search ranking, and extraction merging. API endpoints and ML models are validated through integration testing and training metrics respectively.
