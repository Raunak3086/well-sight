# Graph Module Documentation (`graph/`)

## 1. Overview

The `graph/` module is the knowledge graph foundation of the **eRTMAC-NWIS (Nearby Wells Intelligence System)**. It is responsible for transforming structured well records (extracted from unstructured drilling reports, end-of-well summaries, and geological logs) into an interconnected property graph stored in **Neo4j**.

In addition to persisting well attributes, geological formations, drilling incidents, casing programs, and equipment records, this module computes spatial proximity between wells. By generating bidirectional `OFFSET_OF` relationships based on geographic coordinates, the knowledge graph enables drilling engineers to rapidly query offset wells, analyze historical risks (e.g., stuck pipe, kicks, lost circulation), and evaluate geological formations before drilling new wells.

---

## 2. Directory Structure

```
graph/
├── __init__.py           # Module initializer
├── loader.py             # Neo4j schema management, indexing, and JSON ingestion loader
└── offset_edges.py       # Geospatial distance calculations and offset relationship builder
```

### File Index

| File | Description | Key Components |
| :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/graph/__init__.py) | Package initialization marker. | Package export scope |
| [`loader.py`](file:///d:/PROJECTS/well-sight/graph/loader.py) | Ingests structured JSON data into Neo4j nodes and edges. | [`_number()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L15-L21), [`_coordinate()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L24-L26), [`get_driver()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L28-L34), [`ensure_indexes()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L37-L58), [`load_well_to_graph()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L60-L183), [`process_directory()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L184-L198) |
| [`offset_edges.py`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py) | Computes spatial distances and generates offset well connections. | [`haversine()`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py#L4-L20), [`compute_offset_edges()`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py#L22-L59) |

---

## 3. Knowledge Graph Schema

The knowledge graph models the relational and spatial dimensions of drilling operations. Wells serve as the central hub connected to geological formations, historical drilling events, casing designs, and equipment, as well as neighbouring wells.

```mermaid
erDiagram
    Well ||--o{ Formation : PENETRATES
    Well ||--o{ Event : EXPERIENCED
    Well ||--o{ Casing : HAS_CASING
    Well ||--o{ Equipment : USED
    Well ||--o{ Well : OFFSET_OF

    Well {
        string well_id PK
        string name
        string field_name
        float lat
        float lon
        string spud_date
        float total_depth_m
        string wellbore_trajectory
        string rig_type
        float pore_pressure_ppg
        float fracture_gradient_ppg
    }

    Formation {
        string name PK
        string lithology
    }

    Event {
        string well_id FK
        string type
        float depth_m
        string description
        float mud_weight_ppg
        float npt_hours
        string severity
    }

    Casing {
        string well_id FK
        string casing_type
        float setting_depth_m
        float size_inches
    }

    Equipment {
        string name PK
    }
```

### Relationship Properties

| Relationship | Source Node | Target Node | Properties | Semantics / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `PENETRATES` | `Well` | `Formation` | `top_depth_m` (float), `base_depth_m` (float) | Captures stratigraphic intervals traversed by the wellbore. |
| `EXPERIENCED` | `Well` | `Event` | *None* | Links drilling problems (stuck pipe, kicks, losses) to the well. |
| `HAS_CASING` | `Well` | `Casing` | *None* | Captures casing string configuration and setting depths. |
| `USED` | `Well` | `Equipment` | *None* | Captures rigs, BHA tools, drill bits, and logging tools used. |
| `OFFSET_OF` | `Well` | `Well` | `distance_km` (float) | Bidirectional edge between wells within proximity threshold. |

---

## 4. Module Function Reference

### 4.1 `loader.py`

[`loader.py`](file:///d:/PROJECTS/well-sight/graph/loader.py) contains utility functions, Neo4j connection lifecycle handlers, schema initialization, and transactional batch loading logic for structured well records.

#### [`_number(value, default=None)`](file:///d:/PROJECTS/well-sight/graph/loader.py#L15-L21)
Safely parses numerical values from ingested dictionaries:
- **Parameters:**
  - `value` (*Any*): Value to convert (string, integer, float, or None).
  - `default` (*Optional[float]*): Value returned if conversion fails or input is empty (defaults to `None`).
- **Returns:** `float` or default value.
- **Behavior:** Strips empty strings and handles `TypeError` / `ValueError` exceptions without throwing runtime errors.

#### [`_coordinate(value, minimum, maximum)`](file:///d:/PROJECTS/well-sight/graph/loader.py#L24-L26)
Validates geographical coordinates within valid planetary boundaries:
- **Parameters:**
  - `value` (*Any*): Numeric latitude or longitude value.
  - `minimum` (*float*): Minimum boundary (`-90` for latitude, `-180` for longitude).
  - `maximum` (*float*): Maximum boundary (`90` for latitude, `180` for longitude).
- **Returns:** Validated `float` coordinate, or `None` if invalid or out of range.
- **Safety Guarantee:** Prevents falling back to `(0, 0)` (Null Island), which would generate incorrect spatial relationships.

#### [`get_driver()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L28-L34)
Initializes a Neo4j Bolt driver instance:
- **Returns:** `neo4j.Driver` configured with URI, authentication, and connection timeout from environment variables.
- **Timeout Control:** Configurable via `NEO4J_CONNECTION_TIMEOUT` (defaults to 5 seconds).

#### [`ensure_indexes()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L37-L58)
Applies index definitions on startup to optimize Cypher match operations:
- **Returns:** `bool` (`True` if indexes were applied or verified successfully, `False` otherwise).
- **Execution:** Uses `CREATE INDEX ... IF NOT EXISTS` queries within a Neo4j session.

#### [`load_well_to_graph(structured_data)`](file:///d:/PROJECTS/well-sight/graph/loader.py#L60-L183)
Loads a single structured well JSON dictionary into the Neo4j database:
- **Parameters:**
  - `structured_data` (*dict*): Structured JSON dictionary adhering to the well schema.
- **Graph Ingestion Logic:**
  1. **Well Node:** Creates/merges `(w:Well {well_id: $well_id})` and sets identification, spatial coordinates (`lat`, `lon`), `spud_date`, `total_depth_m`, `wellbore_trajectory`, `rig_type`, `pore_pressure_ppg`, and `fracture_gradient_ppg`.
  2. **Formations:** Merges `(f:Formation {name: $name})` and creates the `(w)-[:PENETRATES]->(f)` edge with `top_depth_m` and `base_depth_m`.
  3. **Drilling Events:** Merges `(e:Event {well_id: $well_id, type: $type, depth_m: $depth_m})` using `ON CREATE SET` and `ON MATCH SET` to prevent duplicate events on repeated runs, and connects via `(w)-[:EXPERIENCED]->(e)`.
  4. **Casing Program:** Merges `(c:Casing {well_id: $well_id, casing_type: $casing_type})`, sets `setting_depth_m` and `size_inches`, and links via `(w)-[:HAS_CASING]->(c)`.
  5. **Equipment:** Merges `(e:Equipment {name: $name})` and connects via `(w)-[:USED]->(e)`.

#### [`process_directory(directory="data/structured")`](file:///d:/PROJECTS/well-sight/graph/loader.py#L184-L198)
Scans a target directory and loads all structured records into Neo4j:
- **Parameters:**
  - `directory` (*str*): File system path containing JSON data (defaults to `"data/structured"`).
  - **Filtering:** Ingests only files ending with `*_structured.json`, skipping intermediate raw dumps (`*_raw.json`).

---

### 4.2 `offset_edges.py`

[`offset_edges.py`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py) calculates geospatial distances between wells and creates offset relationships in the graph.

#### [`haversine(lat1, lon1, lat2, lon2)`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py#L4-L20)
Python implementation of the Haversine formula to compute great-circle distances:
- **Parameters:**
  - `lat1`, `lon1` (*float*): Latitude and longitude of the first point in decimal degrees.
  - `lat2`, `lon2` (*float*): Latitude and longitude of the second point in decimal degrees.
- **Returns:** Distance in kilometers (`float`), using Earth radius $R = 6371.0\text{ km}$.

#### [`compute_offset_edges(threshold_km=10.0)`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py#L22-L59)
Discovers and establishes spatial proximity relationships directly in Neo4j:
- **Parameters:**
  - `threshold_km` (*float*): Maximum radius in kilometers to classify two wells as offsets (default: `10.0`). Must be greater than 0.
- **Algorithm & Cypher Execution:**
  - Matches all pairs of wells `(w1:Well), (w2:Well)` where `w1.well_id < w2.well_id` to eliminate self-comparisons and duplicate bidirectional pairs.
  - Filters out records with `NULL` or out-of-range coordinates.
  - Computes spatial distance using Neo4j's native `point.distance(point({latitude, longitude}), point({latitude, longitude}))` in meters.
  - Creates bidirectional `(w1)-[:OFFSET_OF]->(w2)` and `(w2)-[:OFFSET_OF]->(w1)` relationships with property `distance_km = dist_m / 1000.0`.
  - Returns and logs the total number of relationships created.

---

## 5. Neo4j Indexes

Indexes are created via [`ensure_indexes()`](file:///d:/PROJECTS/well-sight/graph/loader.py#L37-L58) to accelerate Cypher lookups and geospatial edge computations:

| Index Name | Target Node | Property | Query Optimization Purpose |
| :--- | :--- | :--- | :--- |
| `well_id_index` | `:Well` | `well_id` | Primary key lookup for well merging, relationship creation, and API queries. |
| `well_lat_index` | `:Well` | `lat` | Accelerates bounding-box filters and spatial pair queries. |
| `well_lon_index` | `:Well` | `lon` | Accelerates longitude range filtering and proximity calculations. |
| `event_type_index` | `:Event` | `type` | Fast aggregation and filtering by event classification (e.g., stuck pipe, kick, lost circulation). |
| `formation_name_index` | `:Formation` | `name` | Rapid matching of geological units across multiple wells. |

---

## 6. Environment Variables

The module reads configuration parameters from the root `.env` file via `python-dotenv`:

| Variable Name | Required | Default Value | Description |
| :--- | :---: | :--- | :--- |
| `NEO4J_URI` | No | `bolt://localhost:7687` | Connection URI for the Neo4j instance (Bolt / Neo4j protocol). |
| `NEO4J_USER` | No | `neo4j` | Username for Neo4j database authentication. |
| `NEO4J_PASSWORD` | No | `password` | Password for Neo4j database authentication. |
| `NEO4J_CONNECTION_TIMEOUT` | No | `5` | Driver connection timeout threshold in seconds. |

---

## 7. Example Cypher Queries

### Find All Offset Wells Within 10 km of a Target Well
```cypher
MATCH (target:Well {well_id: "WELL-001"})-[r:OFFSET_OF]->(offset:Well)
RETURN offset.well_id AS offset_well_id,
       offset.name AS offset_name,
       r.distance_km AS distance_km,
       offset.total_depth_m AS total_depth_m
ORDER BY distance_km ASC;
```

### Analyze Historical Drilling Incidents in Offset Wells
```cypher
MATCH (target:Well {well_id: "WELL-001"})-[o:OFFSET_OF]->(offset:Well)
MATCH (offset)-[:EXPERIENCED]->(e:Event)
RETURN offset.well_id AS well_id,
       e.type AS event_type,
       e.depth_m AS depth_m,
       e.severity AS severity,
       e.npt_hours AS npt_hours,
       e.description AS description,
       o.distance_km AS distance_km
ORDER BY o.distance_km ASC, e.depth_m ASC;
```

### Find Common Formations and Penetration Depths Across Offset Wells
```cypher
MATCH (target:Well {well_id: "WELL-001"})-[o:OFFSET_OF]->(offset:Well)
MATCH (offset)-[p:PENETRATES]->(f:Formation)
RETURN f.name AS formation_name,
       f.lithology AS lithology,
       avg(p.top_depth_m) AS avg_top_depth,
       avg(p.base_depth_m) AS avg_base_depth,
       count(offset) AS well_count
ORDER BY avg_top_depth ASC;
```

---

## 8. Usage Workflow

To populate the knowledge graph and compute spatial offset edges:

```python
from graph.loader import ensure_indexes, process_directory
from graph.offset_edges import compute_offset_edges

# Step 1: Ensure indexes and constraints exist in Neo4j
ensure_indexes()

# Step 2: Ingest all structured well records from data/structured/
process_directory("data/structured")

# Step 3: Compute spatial offset relationships (within 10 km threshold)
compute_offset_edges(threshold_km=10.0)
```
