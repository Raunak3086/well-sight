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
        "CREATE INDEX document_id_index IF NOT EXISTS FOR (d:Document) ON (d.document_id)",
        "CREATE INDEX remedial_action_index IF NOT EXISTS FOR (r:RemedialAction) ON (r.action_text)",
        "CREATE INDEX lesson_index IF NOT EXISTS FOR (l:Lesson) ON (l.lesson_text)",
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
            basin = structured_data.get("basin") or structured_data.get("_basin", "")
            field_name = structured_data.get("field_name") or structured_data.get("field", "")
            operator = structured_data.get("operator", "OIL")
            status = structured_data.get("status", "historical")
            well_type = structured_data.get("well_type")
            if not well_type:
                traj = (structured_data.get("wellbore_trajectory") or "").lower()
                traj_map = {"vertical": "exploration", "directional": "development", "horizontal": "production", "erd": "extended_reach"}
                well_type = traj_map.get(traj, "development")

            well_query = """
            MERGE (w:Well {well_id: $well_id})
            SET w.name = $well_name,
                w.field_name = $field_name,
                w.field = COALESCE($field, w.field, $field_name),
                w.basin = COALESCE($basin, w.basin, ''),
                w.operator = COALESCE($operator, w.operator, 'OIL'),
                w.status = COALESCE($status, w.status, 'historical'),
                w.well_type = COALESCE($well_type, w.well_type, 'development'),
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
                        field_name=field_name,
                        field=field_name,
                        basin=basin,
                        operator=operator,
                        status=status,
                        well_type=well_type,
                        lat=lat,
                        lon=lon,
                        spud_date=structured_data.get("spud_date", ""),
                        total_depth_m=total_depth,
                        wellbore_trajectory=structured_data.get("wellbore_trajectory", ""),
                        rig_type=structured_data.get("rig_type", ""),
                        pore_pressure_ppg=_number(structured_data.get("pore_pressure_ppg"), 0.0),
                        fracture_gradient_ppg=_number(structured_data.get("fracture_gradient_ppg"), 0.0))

            # Document node if present
            doc_id = structured_data.get("document_id")
            if doc_id:
                doc_query = """
                MATCH (w:Well {well_id: $well_id})
                MERGE (doc:Document {document_id: $doc_id})
                SET doc.title = $doc_title,
                    doc.document_type = $doc_type,
                    doc.date = $doc_date,
                    doc.source_file = $source_file,
                    doc.field = $field,
                    doc.basin = $basin,
                    doc.depth_from_m = $depth_from_m,
                    doc.depth_to_m = $depth_to_m,
                    doc.operator = $operator
                MERGE (w)-[:HAS_DOCUMENT]->(doc)
                """
                session.run(doc_query,
                            well_id=structured_data.get("well_id"),
                            doc_id=doc_id,
                            doc_title=structured_data.get("document_title", doc_id),
                            doc_type=structured_data.get("document_type", "daily_drilling_report"),
                            doc_date=structured_data.get("document_date", ""),
                            source_file=structured_data.get("source_filename") or structured_data.get("source_file", ""),
                            field=field_name,
                            basin=basin,
                            depth_from_m=_number(structured_data.get("depth_from_m"), 0.0),
                            depth_to_m=_number(structured_data.get("depth_to_m"), total_depth),
                            operator=operator)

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

            # Drilling Events with full GraphRAG links
            for event in structured_data.get("drilling_events", []):
                event_type = event.get("event_type", "other")
                remedial_text = event.get("remedial_action", "")
                lesson_text = event.get("lessons_learned", "")
                fmt_name = event.get("formation", "")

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
                    e.severity = $severity,
                    e.start_depth_m = $start_depth_m,
                    e.end_depth_m = $end_depth_m,
                    e.volume_lost_bbl = $volume_lost_bbl,
                    e.lcm_pill = $lcm_pill,
                    e.influx_volume_bbl = $influx_volume_bbl,
                    e.sicp_psi = $sicp_psi,
                    e.sidpp_psi = $sidpp_psi,
                    e.formation = $formation,
                    e.remedial_action = $remedial_action,
                    e.lessons_learned = $lessons_learned,
                    e.source_document = $source_document,
                    e.source_page = $source_page,
                    e.confidence = $confidence
                ON MATCH SET
                    e.description = $description,
                    e.mud_weight_ppg = $mud_weight_ppg,
                    e.npt_hours = $npt_hours,
                    e.severity = $severity,
                    e.start_depth_m = $start_depth_m,
                    e.end_depth_m = $end_depth_m,
                    e.volume_lost_bbl = $volume_lost_bbl,
                    e.lcm_pill = $lcm_pill,
                    e.influx_volume_bbl = $influx_volume_bbl,
                    e.sicp_psi = $sicp_psi,
                    e.sidpp_psi = $sidpp_psi,
                    e.formation = $formation,
                    e.remedial_action = $remedial_action,
                    e.lessons_learned = $lessons_learned,
                    e.source_document = $source_document,
                    e.source_page = $source_page,
                    e.confidence = $confidence
                MERGE (w)-[:EXPERIENCED]->(e)
                MERGE (w)-[:HAS_EVENT]->(e)
                """
                session.run(event_query,
                            well_id=structured_data.get("well_id"),
                            type=event_type,
                            depth_m=_number(event.get("depth_m"), 0.0),
                            description=event.get("description", ""),
                            mud_weight_ppg=_number(event.get("mud_weight_ppg"), 0.0),
                            npt_hours=_number(event.get("npt_hours"), 0.0),
                            severity=event.get("severity", ""),
                            start_depth_m=_number(event.get("start_depth_m"), 0.0),
                            end_depth_m=_number(event.get("end_depth_m"), 0.0),
                            volume_lost_bbl=_number(event.get("volume_lost_bbl"), 0.0),
                            lcm_pill=event.get("lcm_pill", ""),
                            influx_volume_bbl=_number(event.get("influx_volume_bbl"), 0.0),
                            sicp_psi=_number(event.get("sicp_psi"), 0.0),
                            sidpp_psi=_number(event.get("sidpp_psi"), 0.0),
                            formation=fmt_name,
                            remedial_action=remedial_text,
                            lessons_learned=lesson_text,
                            source_document=event.get("source_document", ""),
                            source_page=int(event.get("source_page", 1) or 1),
                            confidence=_number(event.get("confidence"), 1.0))

                # Link Event to Formation
                if fmt_name:
                    session.run("""
                    MATCH (e:Event {well_id: $well_id, type: $type, depth_m: $depth_m})
                    MERGE (f:Formation {name: $formation})
                    MERGE (e)-[:OCCURRED_IN]->(f)
                    """, well_id=structured_data.get("well_id"), type=event_type, depth_m=_number(event.get("depth_m"), 0.0), formation=fmt_name)

                # Link Event to Document
                if doc_id:
                    session.run("""
                    MATCH (e:Event {well_id: $well_id, type: $type, depth_m: $depth_m})
                    MATCH (doc:Document {document_id: $doc_id})
                    MERGE (e)-[:DOCUMENTED_IN]->(doc)
                    """, well_id=structured_data.get("well_id"), type=event_type, depth_m=_number(event.get("depth_m"), 0.0), doc_id=doc_id)

                # Link Event to RemedialAction
                if remedial_text:
                    session.run("""
                    MATCH (e:Event {well_id: $well_id, type: $type, depth_m: $depth_m})
                    MERGE (ra:RemedialAction {action_text: $action_text})
                    SET ra.event_type = $type
                    MERGE (e)-[:HAS_REMEDIATION]->(ra)
                    """, well_id=structured_data.get("well_id"), type=event_type, depth_m=_number(event.get("depth_m"), 0.0), action_text=remedial_text)

                # Link Event to Lesson
                if lesson_text:
                    session.run("""
                    MATCH (e:Event {well_id: $well_id, type: $type, depth_m: $depth_m})
                    MERGE (l:Lesson {lesson_text: $lesson_text})
                    SET l.event_type = $type
                    MERGE (e)-[:HAS_LESSON]->(l)
                    """, well_id=structured_data.get("well_id"), type=event_type, depth_m=_number(event.get("depth_m"), 0.0), lesson_text=lesson_text)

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
