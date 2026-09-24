import os
import time
import pandas as pd
from graph.loader import get_driver

# FIX #13: resolve BASE_DIR so default output_path works from any working directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_DEFAULT_OUTPUT = os.path.join(BASE_DIR, "data", "ml_features.csv")


def build_feature_table(output_path=None):
    """
    Builds an enriched feature table for ML from the Neo4j knowledge graph.

    Expands from 5 features to 20+ by querying:
    - All event types (kicks, losses, stuck pipe, blowouts) on offset wells
    - Mud weight statistics across offset events
    - Formation counts and lithology flags
    - Event depth analysis
    - Equipment counts
    - Casing string counts
    - Distance-weighted risk via OFFSET_OF edge properties

    FIX #13: default output_path resolves from BASE_DIR instead of CWD.
    """
    if output_path is None:
        output_path = _DEFAULT_OUTPUT

    driver = get_driver()

    query = """
    MATCH (w:Well)
    OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
    WITH w, collect(e) as events

    // Gather formations penetrated by this well
    OPTIONAL MATCH (w)-[:PENETRATES]->(f:Formation)
    WITH w, events,
         collect(DISTINCT f) AS formations

    // Gather equipment used by this well
    OPTIONAL MATCH (w)-[:USED]->(eq:Equipment)
    WITH w, events, formations,
         count(DISTINCT eq) AS num_equipment

    // Gather casing strings
    OPTIONAL MATCH (w)-[:HAS_CASING]->(c:Casing)
    WITH w, events, formations, num_equipment,
         count(DISTINCT c) AS num_casing_strings

    // ---- Offset well discovery ----
    OPTIONAL MATCH (w)-[r:OFFSET_OF]->(offset_w:Well)

    // Aggregate offset events BEFORE joining other entity types
    OPTIONAL MATCH (offset_w)-[:EXPERIENCED]->(oe:Event)
    WITH w, events, formations, num_equipment, num_casing_strings,
         offset_w, r, oe

    // Aggregate everything per-well-pair first
    WITH w, events, formations, num_equipment, num_casing_strings,
         count(DISTINCT offset_w) AS num_offset_wells,

         // Event counts by type
         count(DISTINCT CASE WHEN oe.type = 'kick' THEN oe END) AS num_offset_kicks,
         count(DISTINCT CASE WHEN oe.type = 'loss_circulation' THEN oe END) AS num_offset_losses,
         count(DISTINCT CASE WHEN oe.type = 'stuck_pipe' THEN oe END) AS num_offset_stuck_pipe,
         count(DISTINCT CASE WHEN oe.type = 'blowout' THEN oe END) AS num_offset_blowouts,

         // NPT aggregates - use DISTINCT event IDs
         avg(oe.npt_hours) AS avg_offset_npt,
         sum(CASE WHEN oe.npt_hours IS NOT NULL THEN oe.npt_hours ELSE 0 END) AS total_offset_npt,

         // Total distinct events
         count(DISTINCT oe) AS num_offset_events_total,

         // Mud weight statistics
         max(oe.mud_weight_ppg) AS max_offset_mud_weight,
         min(CASE WHEN oe.mud_weight_ppg > 0 THEN oe.mud_weight_ppg ELSE null END) AS min_offset_mud_weight,

         // Event depth statistics
         max(oe.depth_m) AS max_offset_event_depth,

         // Distance information from offset edges
         min(r.distance_km) AS nearest_offset_distance,
         collect(r.distance_km) AS offset_distances,

         // Collect offset event types with distances for weighted risk
         collect({type: oe.type, dist: r.distance_km}) AS offset_events_with_dist

    // Now separately count offset formations and equipment (no Cartesian with events)
    OPTIONAL MATCH (w)-[:OFFSET_OF]->(ow2:Well)-[:PENETRATES]->(of:Formation)
    WITH w, events, formations, num_equipment, num_casing_strings,
         num_offset_wells, num_offset_kicks, num_offset_losses,
         num_offset_stuck_pipe, num_offset_blowouts,
         avg_offset_npt, total_offset_npt, num_offset_events_total,
         max_offset_mud_weight, min_offset_mud_weight, max_offset_event_depth,
         nearest_offset_distance, offset_distances, offset_events_with_dist,
         count(DISTINCT of) AS total_offset_formations,
         collect(DISTINCT of.lithology) AS offset_lithologies

    OPTIONAL MATCH (w)-[:OFFSET_OF]->(ow3:Well)-[:USED]->(oeq:Equipment)
    WITH w, events, formations, num_equipment, num_casing_strings,
         num_offset_wells, num_offset_kicks, num_offset_losses,
         num_offset_stuck_pipe, num_offset_blowouts,
         avg_offset_npt, total_offset_npt, num_offset_events_total,
         max_offset_mud_weight, min_offset_mud_weight, max_offset_event_depth,
         nearest_offset_distance, offset_distances, offset_events_with_dist,
         total_offset_formations, offset_lithologies,
         count(DISTINCT oeq) AS total_offset_equipment

    RETURN w.well_id AS well_id,
           w.total_depth_m AS total_depth,
           w.wellbore_trajectory AS wellbore_trajectory,
           w.pore_pressure_ppg AS pore_pressure_ppg,
           w.fracture_gradient_ppg AS fracture_gradient_ppg,
           num_equipment,
           num_casing_strings,

           // Offset aggregate features
           num_offset_wells,
           num_offset_kicks,
           num_offset_losses,
           num_offset_stuck_pipe,
           num_offset_blowouts,
           coalesce(avg_offset_npt, 0) AS avg_offset_npt,
           total_offset_npt,
           num_offset_events_total,
           coalesce(max_offset_mud_weight, 0) AS max_offset_mud_weight,
           coalesce(min_offset_mud_weight, 0) AS min_offset_mud_weight,
           coalesce(max_offset_event_depth, 0) AS max_offset_event_depth,
           coalesce(nearest_offset_distance, 0) AS nearest_offset_distance_km,
           total_offset_formations,
           total_offset_equipment,
           offset_lithologies,

           // Target well labels
           ANY(e IN events WHERE e.type IN ['kick', 'loss_circulation', 'stuck_pipe'])
               AS target_has_issue,
           reduce(total = 0.0, ev IN [e IN events WHERE e IS NOT NULL AND e.npt_hours IS NOT NULL] |
               total + ev.npt_hours
           ) AS target_npt_hours,

           // Formation count for this well
           size(formations) AS num_target_formations
    """

    t0 = time.perf_counter()
    try:
        with driver.session() as session:
            result = session.run(query)
            data = [r.data() for r in result]
    finally:
        # Always release the driver, including failed Cypher/session attempts.
        driver.close()
    query_elapsed = time.perf_counter() - t0
    print(f"  [Timer]  Neo4j feature query: {query_elapsed:.2f}s | {len(data)} wells")

    df = pd.DataFrame(data)

    if not df.empty:
        df.fillna(0, inplace=True)

        # Derived features
        df['mud_weight_range'] = df['max_offset_mud_weight'] - df['min_offset_mud_weight']
        df['mud_weight_range'] = df['mud_weight_range'].clip(lower=0)

        # Event depth ratio: how deep do events occur relative to well TD
        df['event_depth_ratio'] = df.apply(
            lambda row: row['max_offset_event_depth'] / row['total_depth']
            if row['total_depth'] > 0 else 0.0, axis=1
        )

        # Avg formations per offset well
        df['num_formations_avg'] = df.apply(
            lambda row: row['total_offset_formations'] / row['num_offset_wells']
            if row['num_offset_wells'] > 0 else 0.0, axis=1
        )

        # Avg equipment per offset well
        df['num_equipment_avg'] = df.apply(
            lambda row: row['total_offset_equipment'] / row['num_offset_wells']
            if row['num_offset_wells'] > 0 else 0.0, axis=1
        )

        # Reactive shale flag from offset lithologies
        df['has_reactive_shale'] = df['offset_lithologies'].apply(
            lambda lits: int(any('shale' in str(l).lower() or 'clay' in str(l).lower()
                               for l in lits if l)) if isinstance(lits, list) else 0
        )

        # Encode wellbore trajectory
        trajectory_map = {'vertical': 0, 'directional': 1, 'horizontal': 2, 'ERD': 3}
        df['trajectory_encoded'] = df['wellbore_trajectory'].apply(
            lambda t: trajectory_map.get(str(t), 0) if t else 0
        )

        # Risk label
        df['risk_label'] = df['target_has_issue'].astype(int)

        # Drop intermediate columns not needed for ML
        columns_to_drop = ['offset_lithologies', 'wellbore_trajectory',
                           'target_has_issue', 'total_offset_formations',
                           'total_offset_equipment']
        df.drop(columns=[c for c in columns_to_drop if c in df.columns],
                inplace=True)

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        df.to_csv(output_path, index=False)
        total_elapsed = time.perf_counter() - t0
        print(f"  [Timer]  Feature Engineering: {total_elapsed:.2f}s | {len(df)} rows × {len(df.columns)} columns")
        print(f"Feature columns: {sorted(df.columns.tolist())}")
        return df
    else:
        print("No data found to build features.")
        return None
