import os
import json
import time
from neo4j import GraphDatabase
from dotenv import load_dotenv
from tqdm import tqdm

# Load .env from the project root directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

NEO4J_URI = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = os.environ.get("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = os.environ.get("NEO4J_PASSWORD", "password")


def _number(value, default=None):
    if value is None or value == "":
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _coordinate(value, minimum, maximum):
    value = _number(value)
    return value if value is not None and minimum <= value <= maximum else None

def get_driver():
    timeout = float(os.environ.get("NEO4J_CONNECTION_TIMEOUT", "5"))
    return GraphDatabase.driver(
        NEO4J_URI,
        auth=(NEO4J_USER, NEO4J_PASSWORD),
        connection_timeout=timeout,
    )


def ensure_indexes():
    """Creates indexes and constraints on startup for query performance."""
    driver = get_driver()
    index_queries = [
        "CREATE INDEX well_id_index IF NOT EXISTS FOR (w:Well) ON (w.well_id)",
        "CREATE INDEX well_lat_index IF NOT EXISTS FOR (w:Well) ON (w.lat)",
        "CREATE INDEX well_lon_index IF NOT EXISTS FOR (w:Well) ON (w.lon)",
        "CREATE INDEX event_type_index IF NOT EXISTS FOR (e:Event) ON (e.type)",
        "CREATE INDEX formation_name_index IF NOT EXISTS FOR (f:Formation) ON (f.name)",
    ]
    try:
        with driver.session() as session:
            for q in index_queries:
                session.run(q)
        print("Neo4j indexes ensured.")
        return True
    except Exception as e:
        print(f"Warning: Could not create indexes: {e}")
        return False
    finally:
        driver.close()


def load_well_to_graph(structured_data):
    """Loads a structured JSON record into Neo4j using Cypher MERGE statements."""
    driver = None
    try:
        driver = get_driver()

        with driver.session() as session:
            # Missing coordinates must remain missing; (0, 0) is not a valid
            # fallback because it creates a false offset location.
            lat = _coordinate(structured_data.get("latitude"), -90, 90)
            lon = _coordinate(structured_data.get("longitude"), -180, 180)
            total_depth = _number(structured_data.get("total_depth_m"), 0.0)

            # Create/Merge Well Node — now includes new schema fields
            well_query = """
            MERGE (w:Well {well_id: $well_id})
            SET w.name = $well_name,
                w.field_name = $field_name,
                w.lat = $lat,
                w.lon = $lon,
                w.spud_date = $spud_date,
                w.total_depth_m = $total_depth_m,
                w.wellbore_trajectory = $wellbore_trajectory,
                w.rig_type = $rig_type,
                w.pore_pressure_ppg = $pore_pressure_ppg,
                w.fracture_gradient_ppg = $fracture_gradient_ppg
            """
            session.run(well_query,
                        well_id=structured_data.get("well_id"),
                        well_name=structured_data.get("well_name", ""),
                        field_name=structured_data.get("field_name", ""),
                        lat=lat,
                        lon=lon,
                        spud_date=structured_data.get("spud_date", ""),
                        total_depth_m=total_depth,
                        wellbore_trajectory=structured_data.get("wellbore_trajectory", ""),
                        rig_type=structured_data.get("rig_type", ""),
                        pore_pressure_ppg=_number(structured_data.get("pore_pressure_ppg"), 0.0),
                        fracture_gradient_ppg=_number(structured_data.get("fracture_gradient_ppg"), 0.0))

            # Formations
            for form in structured_data.get("formations", []):
                form_query = """
                MATCH (w:Well {well_id: $well_id})
                MERGE (f:Formation {name: $name})
                SET f.lithology = $lithology
                MERGE (w)-[r:PENETRATES]->(f)
                SET r.top_depth_m = $top_depth_m,
                    r.base_depth_m = $base_depth_m
                """
                session.run(form_query,
                            well_id=structured_data.get("well_id"),
                            name=form.get("name", "Unknown"),
                            lithology=form.get("lithology", ""),
                            top_depth_m=_number(form.get("top_depth_m"), 0.0),
                            base_depth_m=_number(form.get("base_depth_m"), 0.0))

            # -- FIX #6: use MERGE instead of CREATE to prevent duplicate Event nodes --
            for event in structured_data.get("drilling_events", []):
                event_query = """
                MATCH (w:Well {well_id: $well_id})
                MERGE (e:Event {
                    well_id: $well_id,
                    type: $type,
                    depth_m: $depth_m
                })
                ON CREATE SET
                    e.description = $description,
                    e.mud_weight_ppg = $mud_weight_ppg,
                    e.npt_hours = $npt_hours,
                    e.severity = $severity
                ON MATCH SET
                    e.description = $description,
                    e.mud_weight_ppg = $mud_weight_ppg,
                    e.npt_hours = $npt_hours,
                    e.severity = $severity
                MERGE (w)-[:EXPERIENCED]->(e)
                """
                session.run(event_query,
                            well_id=structured_data.get("well_id"),
                            type=event.get("event_type", "other"),
                            depth_m=_number(event.get("depth_m"), 0.0),
                            description=event.get("description", ""),
                            mud_weight_ppg=_number(event.get("mud_weight_ppg"), 0.0),
                            npt_hours=_number(event.get("npt_hours"), 0.0),
                            severity=event.get("severity", ""))

            # Casing program — new schema field
            for casing in structured_data.get("casing_program", []):
                casing_query = """
                MATCH (w:Well {well_id: $well_id})
                MERGE (c:Casing {
                    well_id: $well_id,
                    casing_type: $casing_type
                })
                SET c.setting_depth_m = $setting_depth_m,
                    c.size_inches = $size_inches
                MERGE (w)-[:HAS_CASING]->(c)
                """
                session.run(casing_query,
                            well_id=structured_data.get("well_id"),
                            casing_type=casing.get("casing_type", "unknown"),
                            setting_depth_m=_number(casing.get("setting_depth_m"), 0.0),
                            size_inches=_number(casing.get("size_inches"), 0.0))

            # Equipment
            for eq in structured_data.get("equipment", []):
                eq_query = """
                MATCH (w:Well {well_id: $well_id})
                MERGE (e:Equipment {name: $name})
                MERGE (w)-[:USED]->(e)
                """
                session.run(eq_query,
                            well_id=structured_data.get("well_id"),
                            name=eq)

            print(f"Successfully loaded well {structured_data.get('well_id')} into Neo4j.")
    except Exception as e:
        print(f"Error loading well {structured_data.get('well_id')} into Neo4j: {e}")
        raise
    finally:
        if driver is not None:
            driver.close()

def process_directory(directory="data/structured"):
    """Loads all structured JSON files in a directory to Neo4j.
    -- FIX #3: only process *_structured.json files, skip *_raw.json --
    """
    if not os.path.exists(directory):
        print(f"Directory {directory} does not exist. Skipping.")
        return
    files = [f for f in os.listdir(directory) if f.endswith("_structured.json")]
    if not files:
        print("  No structured JSON files found to load.")
        return
    t0 = time.perf_counter()
    for filename in tqdm(files, desc="  Graph Loading", unit="well",
                         bar_format="  {l_bar}{bar}| {n_fmt}/{total_fmt} [{elapsed}<{remaining}]"):
        filepath = os.path.join(directory, filename)
        with open(filepath, 'r') as f:
            data = json.load(f)
            load_well_to_graph(data)
    elapsed = time.perf_counter() - t0
    print(f"  [Timer]  Graph Loading: {elapsed:.2f}s | {len(files)} wells loaded")
