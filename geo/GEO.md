# Geospatial Intelligence Module (`geo/`)

The `geo/` module delivers spatial intelligence, offset well analysis, and interactive geospatial mapping for the eRTMAC-NWIS platform. It bridges graph database spatial querying ([Neo4j](file:///d:/PROJECTS/well-sight/graph/loader.py)), geospatial distance mathematics ([Haversine](file:///d:/PROJECTS/well-sight/graph/offset_edges.py)), and interactive HTML map generation ([Folium](https://python-visualization.github.io/folium/)).

---

## Table of Contents

1. [Overview & Architecture](#overview--architecture)
2. [Directory Structure](#directory-structure)
3. [Module Functions](#module-functions)
   - [`validate_location`](#validatelocationtarget_lat-target_lon-radius_km)
   - [`_fetch_wells_with_events`](#_fetch_wells_with_events)
   - [`_fetch_nearby_wells_with_events`](#_fetch_nearby_wells_with_eventstarget_lat-target_lon-radius_km)
   - [`_filter_by_radius`](#_filter_by_radiuswells-target_lat-target_lon-radius_km)
   - [`get_nearby_well_ids`](#get_nearby_well_idstarget_lat-target_lon-radius_km100)
   - [`compute_offset_stats`](#compute_offset_statsnearby_wells)
   - [`generate_offset_map`](#generate_offset_maptarget_lat-target_lon-radius_km100-output_htmlnone)
4. [Offset Statistics Table (18 Metrics)](#offset-statistics-table-18-metrics)
5. [Map Visualization & Marker Color Coding](#map-visualization--marker-color-coding)
6. [Inverse-Distance-Weighted (IDW) Risk Formula](#inverse-distance-weighted-idw-risk-formula)
7. [System Integrations](#system-integrations)
8. [Dependencies](#dependencies)
9. [Code Examples](#code-examples)

---

## Overview & Architecture

When planning a new wellbore, drilling engineers must evaluate offset historical wells within a designated operational radius (typically 5 to 50 km). The `geo/` module enables:

- **Spatial Indexing & Querying:** Efficient radius querying in Neo4j using native point geometries (`point.distance`).
- **Hazard Aggregation:** Extraction of 18 distinct drilling hazard and formation metrics (kicks, losses, stuck pipe, blowouts, mud weight operating windows, reactive shales, depleted sands, and NPT).
- **Proximity-Based Risk Scoring:** Computing an Inverse-Distance-Weighted (IDW) risk metric reflecting event severity and proximity.
- **Interactive Mapping:** Generating standalone Folium HTML maps with color-coded severity markers and enriched popup tooltips.
- **Semantic Search Filtering:** Supplying offset well ID sets to the FAISS vector search engine (`/chat`) for geographically bounded retrieval-augmented generation.

```mermaid
flowchart TD
    User([Drilling Engineer / API Request]) --> API[FastAPI /assess_location or /wells/nearby]
    API --> VL[validate_location]
    VL --> FN[_fetch_nearby_wells_with_events]
    
    subgraph Neo4j Database
        FN -->|Spatial Cypher: point.distance| N4J[(Neo4j Graph)]
        N4J -->|Well + Event + Formation + Equipment Nodes| FN
    end
    
    FN --> FR[_filter_by_radius]
    FR -->|Haversine Sort & Filter| NearbyWells[Sorted Nearby Wells List]
    
    NearbyWells --> COS[compute_offset_stats]
    COS -->|18 Enriched Metrics| ML[ML Risk Predictor / Assessment]
    
    NearbyWells --> GOM[generate_offset_map]
    GOM -->|Folium HTML + CSS| MapHTML[Interactive Map /map.html]
    
    NearbyWells --> GID[get_nearby_well_ids]
    GID -->|Set of Well IDs| FAISS[FAISS Vector Search Filter]
```

---

## Directory Structure

```text
geo/
├── __init__.py      # Python package marker (empty)
├── map_view.py      # Core geospatial logic, Neo4j queries, Folium rendering, offset stats
└── GEO.md           # Module documentation
```

### File Manifest

| File | Description | Lines of Code | Key Exports |
| :--- | :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/geo/__init__.py) | Package initialization marker. | 0 | — |
| [`map_view.py`](file:///d:/PROJECTS/well-sight/geo/map_view.py) | Geospatial querying, offset aggregation, risk calculation, and Folium map rendering. | 328 | [`validate_location`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L9-L15), [`_fetch_wells_with_events`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L18-L60), [`_fetch_nearby_wells_with_events`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L63-L109), [`_filter_by_radius`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L112-L122), [`get_nearby_well_ids`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L125-L130), [`compute_offset_stats`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L133-L258), [`generate_offset_map`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L261-L327) |

---

## Module Functions

All functions reside in [`geo/map_view.py`](file:///d:/PROJECTS/well-sight/geo/map_view.py).

### `validate_location(target_lat, target_lon, radius_km)`

Validates geographic coordinates and search radius boundaries before invoking database or calculation routines.

- **Parameters:**
  - `target_lat` (*float*): Target latitude in decimal degrees.
  - `target_lon` (*float*): Target longitude in decimal degrees.
  - `radius_km` (*float*): Offset search radius in kilometers.
- **Validation Rules:**
  - Latitude: $-90.0 \le \text{target\_lat} \le 90.0$
  - Longitude: $-180.0 \le \text{target\_lon} \le 180.0$
  - Radius: $0.0 < \text{radius\_km} \le 1000.0$
- **Raises:**
  - `ValueError`: If any argument falls outside valid operational bounds.

```python
def validate_location(target_lat, target_lon, radius_km):
    if not (-90 <= target_lat <= 90):
        raise ValueError("Latitude must be between -90 and 90")
    if not (-180 <= target_lon <= 180):
        raise ValueError("Longitude must be between -180 and 180")
    if not (0 < radius_km <= 1000):
        raise ValueError("radius_km must be greater than 0 and no more than 1000")
```

---

### `_fetch_wells_with_events()`

Queries Neo4j for **all** well nodes in the database along with associated event, formation, equipment, and casing relationships.

- **Returns:** `list[dict]` — List of well dictionaries containing historical events, NPT hours, mud weights, lithologies, pore pressure, fracture gradient, and equipment/casing counts.
- **Cypher Relationship Pattern:**
  ```cypher
  MATCH (w:Well)
  OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
  OPTIONAL MATCH (w)-[:PENETRATES]->(f:Formation)
  OPTIONAL MATCH (w)-[:USED]->(eq:Equipment)
  OPTIONAL MATCH (w)-[:HAS_CASING]->(c:Casing)
  ```
- **Error Handling:** Catches database communication errors, prints a diagnostic warning, and closes the driver session safely.

---

### `_fetch_nearby_wells_with_events(target_lat, target_lon, radius_km)`

Queries Neo4j using native spatial geometry functions (`point.distance`) to find wells within `radius_km` of the target coordinates.

- **Parameters:**
  - `target_lat` (*float*): Proposed location latitude.
  - `target_lon` (*float*): Proposed location longitude.
  - `radius_km` (*float*): Radius in kilometers (converted to meters $r_m = r_{km} \times 1000.0$).
- **Cypher Spatial Query:**
  ```cypher
  WITH point({latitude: $target_lat, longitude: $target_lon}) AS target_point
  MATCH (w:Well)
  WHERE w.lat IS NOT NULL AND w.lon IS NOT NULL
    AND point.distance(point({latitude: w.lat, longitude: w.lon}), target_point) <= $radius_m
  OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
  OPTIONAL MATCH (w)-[:PENETRATES]->(f:Formation)
  OPTIONAL MATCH (w)-[:USED]->(eq:Equipment)
  OPTIONAL MATCH (w)-[:HAS_CASING]->(c:Casing)
  WITH w,
       collect(DISTINCT e) AS event_nodes,
       collect(DISTINCT e.type) AS event_types,
       collect(DISTINCT f) AS formation_nodes,
       count(DISTINCT eq) AS num_equipment,
       count(DISTINCT c) AS num_casing_strings
  RETURN w.well_id AS id, w.name AS name,
         w.lat AS lat, w.lon AS lon,
         w.total_depth_m AS total_depth_m,
         w.wellbore_trajectory AS wellbore_trajectory,
         w.pore_pressure_ppg AS pore_pressure_ppg,
         w.fracture_gradient_ppg AS fracture_gradient_ppg,
         event_types AS events,
         [ev IN event_nodes WHERE ev.npt_hours IS NOT NULL | ev.npt_hours] AS npt_list,
         [ev IN event_nodes WHERE ev.mud_weight_ppg IS NOT NULL AND ev.mud_weight_ppg > 0 | ev.mud_weight_ppg] AS mud_weights,
         [ev IN event_nodes WHERE ev.depth_m IS NOT NULL | ev.depth_m] AS event_depths,
         [ev IN event_nodes | ev.type] AS event_type_list,
         [f IN formation_nodes | f.lithology] AS lithologies,
         size(formation_nodes) AS num_formations,
         num_equipment,
         num_casing_strings
  ```
- **Returns:** `list[dict]` — Unsorted list of matching well dictionaries.

---

### `_filter_by_radius(wells, target_lat, target_lon, radius_km)`

Performs client-side geometric post-filtering using the spherical Haversine formula from [`graph.offset_edges.haversine`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py#L4-L20).

- **Purpose:**
  1. Computes exact great-circle distance between target and each well: `dist = round(haversine(lat1, lon1, lat2, lon2), 2)`.
  2. Injects the `"distance"` (km) field into the well dictionary.
  3. Filters out any wells exceeding `radius_km`.
  4. Sorts wells ascending by distance (`key=lambda w: w["distance"]`).
- **Returns:** `list[dict]` — Distance-sorted list of nearby wells.

---

### `get_nearby_well_ids(target_lat, target_lon, radius_km=10.0)`

Lightweight helper designed for the RAG chat pipeline ([`/chat`](file:///d:/PROJECTS/well-sight/api/main.py#L540)).

- **Purpose:** Extracts the unique set of well IDs within the search radius to constrain FAISS vector chunk filtering.
- **Returns:** `set[str]` — Set of well identifier strings (e.g., `{"WELL-001", "WELL-004", "WELL-012"}`).

---

### `compute_offset_stats(nearby_wells)`

Core aggregation engine that converts a list of nearby well records into **18 engineered offset risk metrics**.

- **Parameters:**
  - `nearby_wells` (*list[dict]*): Filtered and distance-annotated well dictionaries from [`_filter_by_radius`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L112-L122).
- **Processing Highlights:**
  - Counts specific hazard events: `kick`, `loss_circulation`, `stuck_pipe`, `blowout`.
  - Determines operational mud weight envelope: minimum, maximum, and range.
  - Analyzes lithology flags for reactive shales (`"shale"` or `"clay"`) and depleted sands (`"sand"` + `loss_circulation`).
  - Calculates average and total Non-Productive Time (NPT).
  - Computes the Inverse-Distance-Weighted (IDW) risk score.
- **Returns:** `dict` containing the 18 statistical metrics.

---

### `generate_offset_map(target_lat, target_lon, radius_km=10.0, output_html=None)`

Renders an interactive Folium map visualization of the target well and offset wells.

- **Parameters:**
  - `target_lat` (*float*): Target latitude.
  - `target_lon` (*float*): Target longitude.
  - `radius_km` (*float*, default: `10.0`): Radius in kilometers.
  - `output_html` (*str | None*, default: `None`): Destination file path. If `None`, defaults to `data/map.html`.
- **Map Elements:**
  - **Base Map:** `folium.Map(location=[target_lat, target_lon], zoom_start=12)`.
  - **Target Marker:** Blue `folium.Marker` with `icon='info-sign'` labeled `"Proposed Location"`.
  - **Offset Wells:** `folium.CircleMarker` (radius 8px, filled) with color-coded hazard levels and HTML popups.
- **HTML Popups Display:**
  - Well name / ID
  - Haversine distance in km
  - Encountered events summary
  - Mud weight range (`ppg`)
  - Formations penetrated count
  - Total historical NPT in hours
- **Returns:** `tuple[folium.Map, list[dict]]` — The Folium map object and the list of sorted nearby wells.

---

## Offset Statistics Table (18 Metrics)

The 18 metrics computed by [`compute_offset_stats`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L133-L258) provide feature inputs for ML risk models ([`ml/train_rf.py`](file:///d:/PROJECTS/well-sight/ml/train_rf.py), [`ml/ensemble.py`](file:///d:/PROJECTS/well-sight/ml/ensemble.py)) and automated engineering reports:

| # | Metric Key | Data Type | Units / Range | Description & Calculation |
| :-: | :--- | :---: | :---: | :--- |
| **1** | `num_offset_wells` | `int` | $\ge 0$ | Total number of offset wells found within the specified search radius $R$. |
| **2** | `num_offset_kicks` | `int` | $\ge 0$ | Total count of well control kick incidents recorded across all offset wells. |
| **3** | `num_offset_losses` | `int` | $\ge 0$ | Total count of lost circulation incidents recorded across offset wells. |
| **4** | `avg_offset_npt` | `float` | Hours ($\text{hrs}$) | Mean non-productive time per incident for all events where $\text{NPT} > 0$. |
| **5** | `num_offset_stuck_pipe` | `int` | $\ge 0$ | Total count of stuck pipe incidents recorded across offset wells. |
| **6** | `num_offset_blowouts` | `int` | $\ge 0$ | Total count of uncontrolled blowout incidents across offset wells. |
| **7** | `max_offset_mud_weight` | `float` | $\text{ppg}$ | Maximum historical drilling mud weight recorded during offset drilling events. |
| **8** | `min_offset_mud_weight` | `float` | $\text{ppg}$ | Minimum historical drilling mud weight recorded during offset drilling events. |
| **9** | `mud_weight_range` | `float` | $\text{ppg}$ | Operating mud weight window span ($\text{max\_mud} - \text{min\_mud}$). |
| **10** | `num_formations_avg` | `float` | Count | Average count of distinct formation layers penetrated per offset well. |
| **11** | `has_reactive_shale` | `bool` | `True` / `False` | `True` if any offset formation lithology contains `"shale"` or `"clay"`. |
| **12** | `has_depleted_sand` | `bool` | `True` / `False` | `True` if sand lithology is present in a well that experienced lost circulation. |
| **13** | `max_offset_event_depth` | `float` | Meters ($\text{m}$) | Deepest measured depth at which an offset hazard event occurred. |
| **14** | `total_offset_npt_hours` | `float` | Hours ($\text{hrs}$) | Cumulative historical NPT hours summed across all offset well events. |
| **15** | `num_offset_events_total` | `int` | $\ge 0$ | Aggregate count of all recorded events (kicks, losses, stuck pipe, blowouts, etc.). |
| **16** | `nearest_offset_distance_km`| `float` | Kilometers ($\text{km}$) | Haversine distance to the closest offset well ($0.0$ if no wells found). |
| **17** | `num_equipment_avg` | `float` | Count | Average count of unique equipment items utilized per offset well. |
| **18** | `offset_distance_weighted_risk` | `float` | $\ge 0.0$ | Cumulative hazard risk score weighted inversely by offset well proximity. |

---

## Map Visualization & Marker Color Coding

[`generate_offset_map`](file:///d:/PROJECTS/well-sight/geo/map_view.py#L261-L327) uses a color-coded triage system based on past drilling hazards:

```mermaid
graph TD
    Start[Evaluate Offset Well Events] --> CheckSevere{Contains 'kick' or 'blowout'?}
    CheckSevere -- Yes --> RedMarker[RED Circle Marker<br>Critical Well Control Risk]
    CheckSevere -- No --> CheckModerate{Contains 'loss_circulation' or 'stuck_pipe'?}
    CheckModerate -- Yes --> OrangeMarker[ORANGE Circle Marker<br>Operational Hazard]
    CheckModerate -- No --> GreenMarker[GREEN Circle Marker<br>Clean Historical Record]
```

### Marker Hierarchy & Style Reference

| Marker Type | Styling | Color | Trigger Conditions | Significance |
| :--- | :--- | :---: | :--- | :--- |
| **Target Location** | `folium.Marker` (Standard Pin) | **Blue** (`#3388ff`) | Proposed drilling site $(\text{lat}, \text{lon})$ | Center of the offset search radius. |
| **High Severity Hazard** | `folium.CircleMarker` (Radius 8) | **Red** (`#d63031`) | `kick` or `blowout` in well event history | Severe well control incident; indicates narrow mud window or overpressured zones. |
| **Moderate Operational Hazard** | `folium.CircleMarker` (Radius 8) | **Orange** (`#e17055`) | `loss_circulation` or `stuck_pipe` in event history | Geomechanical or pressure imbalance; differential sticking or thief zones. |
| **Clean / Routine History** | `folium.CircleMarker` (Radius 8) | **Green** (`#00b894`) | No critical events recorded | Standard drilling operations without major non-productive time incidents. |

### Popup Template Example

When clicking an offset well marker, Folium displays an enriched HTML tooltip:

```html
<b>WELL-007 (Alpha Exploration)</b><br>
Distance: 3.4 km<br>
Events: kick, loss_circulation<br>
Mud Weight: 10.2–12.8 ppg<br>
Formations: 4<br>
Total NPT: 42.5 hrs
```

---

## Inverse-Distance-Weighted (IDW) Risk Formula

Geological hazards are spatially continuous: a kick or blowout occurring $500\text{ m}$ away poses a significantly higher risk to a proposed well than one occurring $25\text{ km}$ away.

The `offset_distance_weighted_risk` metric incorporates this spatial decay:

$$\text{Risk}_{\text{IDW}} = \sum_{w \in \mathcal{W}_{\text{nearby}}} \left( \frac{1}{\max(d_w, 0.1)} \times \sum_{e \in E_w} \mathbb{I}(e \in \mathcal{H}) \right)$$

### Notation & Parameter Definitions

- $\mathcal{W}_{\text{nearby}}$: Set of offset wells within radius $R$ ($\{w \mid d_w \le R\}$).
- $d_w$: Spherical Haversine distance in kilometers from the target coordinates $(\phi_t, \lambda_t)$ to offset well $w = (\phi_w, \lambda_w)$.
- $\max(d_w, 0.1)$: Distance clamp preventing division by zero when an offset well is nearly co-located with the target. Caps the maximum proximity weight at $10.0$ ($\text{weight} = \frac{1}{0.1} = 10.0$ for $d_w < 100\text{ m}$).
- $E_w$: List of all historical events recorded for well $w$.
- $\mathcal{H}$: Set of critical hazard event types:
  $$\mathcal{H} = \{\text{'kick'}, \text{'loss\_circulation'}, \text{'stuck\_pipe'}, \text{'blowout'}\}$$
- $\mathbb{I}(\cdot)$: Indicator function returning $1$ if the event is in $\mathcal{H}$, else $0$.

### Implementation in Python

```python
if dist > 0:
    weight = 1.0 / max(dist, 0.1)
    well_risk_events = sum(
        1 for e in event_type_list
        if e in ("kick", "loss_circulation", "stuck_pipe", "blowout")
    )
    distance_weighted_risk += weight * well_risk_events
```

---

## System Integrations

The `geo/` module is consumed across several subsystems of eRTMAC-NWIS:

```mermaid
graph LR
    subgraph Geo Module
        MV[geo/map_view.py]
    end

    subgraph API Layer
        EP1["GET /wells/nearby"]
        EP2["POST /assess_location"]
        EP3["POST /chat"]
        EP4["POST /reports/generate"]
    end

    subgraph RAG Pipeline
        FINDEX[search/faiss_index.py]
    end

    subgraph ML Pipeline
        ML_PRED[ml/train_rf.py / ml/ensemble.py]
    end

    MV -->|generate_offset_map| EP1
    MV -->|compute_offset_stats + generate_offset_map| EP2
    MV -->|get_nearby_well_ids| EP3
    EP3 -->|Filter well_ids| FINDEX
    EP2 -->|18 Feature Metrics| ML_PRED
    MV -->|Map rendering| EP4
```

1. **API Endpoints ([`api/main.py`](file:///d:/PROJECTS/well-sight/api/main.py)):**
   - [`GET /wells/nearby`](file:///d:/PROJECTS/well-sight/api/main.py#L241-L248): Returns nearby well JSON records and rendered HTML map string.
   - [`POST /assess_location`](file:///d:/PROJECTS/well-sight/api/main.py#L256-L300): Merges user input parameters with auto-calculated offset statistics from `compute_offset_stats` for unified ML risk predictions.
   - [`POST /chat`](file:///d:/PROJECTS/well-sight/api/main.py#L540): Uses `get_nearby_well_ids(lat, lon, radius)` to limit semantic vector search to relevant offset wells.
   - [`POST /reports/generate`](file:///d:/PROJECTS/well-sight/api/main.py#L650): Embeds offset spatial statistics and map captures into PDF risk assessment reports.

2. **Graph Database ([`graph/loader.py`](file:///d:/PROJECTS/well-sight/graph/loader.py), [`graph/offset_edges.py`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py)):**
   - Retrieves well coordinates, formation intervals, event history, and casing programs.
   - Uses `haversine()` great-circle distance algorithm for exact distance calculations.

3. **Machine Learning ([`ml/build_features.py`](file:///d:/PROJECTS/well-sight/ml/build_features.py), [`ml/train_rf.py`](file:///d:/PROJECTS/well-sight/ml/train_rf.py)):**
   - Consumes offset statistics (`num_offset_kicks`, `num_offset_losses`, `avg_offset_npt`, `mud_weight_range`, `offset_distance_weighted_risk`) as input features for Random Forest and Ensemble risk classifiers.

---

## Dependencies

- **[Folium](https://python-visualization.github.io/folium/):** Generates interactive Leaflet.js-powered HTML maps with customizable markers, popups, and zoom controls.
- **[Neo4j Python Driver (`neo4j`)](https://neo4j.com/docs/python-manual/current/):** Executes Cypher queries and utilizes spatial indexing functions (`point({latitude, longitude})` and `point.distance()`).
- **[`graph.loader`](file:///d:/PROJECTS/well-sight/graph/loader.py):** Provides managed Neo4j connection sessions via `get_driver()`.
- **[`graph.offset_edges`](file:///d:/PROJECTS/well-sight/graph/offset_edges.py):** Provides the mathematical `haversine(lat1, lon1, lat2, lon2)` function.

---

## Code Examples

### 1. Generating an Offset Map and Calculating Risk Stats

```python
from geo.map_view import generate_offset_map, compute_offset_stats, validate_location

target_lat = 27.4521
target_lon = 94.9213
radius_km = 15.0

# 1. Validate inputs
validate_location(target_lat, target_lon, radius_km)

# 2. Generate interactive map and fetch nearby wells
folium_map, nearby_wells = generate_offset_map(
    target_lat=target_lat,
    target_lon=target_lon,
    radius_km=radius_km,
    output_html="data/offset_map.html"
)

# 3. Compute 18 enriched offset metrics
stats = compute_offset_stats(nearby_wells)

print(f"Found {stats['num_offset_wells']} offset wells within {radius_km} km.")
print(f"Total Historical Kicks: {stats['num_offset_kicks']}")
print(f"Total Historical Losses: {stats['num_offset_losses']}")
print(f"Mud Weight Window: {stats['min_offset_mud_weight']} - {stats['max_offset_mud_weight']} ppg")
print(f"Distance-Weighted Risk Score: {stats['offset_distance_weighted_risk']}")
```

### 2. Filtering FAISS RAG Retrieval by Spatial Radius

```python
from geo.map_view import get_nearby_well_ids
from search.faiss_index import FAISSIndex

target_lat = 28.1200
target_lon = 95.3100
radius_km = 20.0

# Retrieve well IDs in the target neighborhood
nearby_ids = get_nearby_well_ids(target_lat, target_lon, radius_km=radius_km)
print(f"Filtering RAG context to {len(nearby_ids)} nearby well IDs: {nearby_ids}")

# Perform vector search constrained to these offset wells
index = FAISSIndex()
index.load()
query = "What mud weight was used when lost circulation occurred?"
results = index.search(query, top_k=5, filter_well_ids=nearby_ids)
```
