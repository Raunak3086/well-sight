import os
import folium
from graph.loader import get_driver
from graph.offset_edges import haversine

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def validate_location(target_lat, target_lon, radius_km):
    if not (-90 <= target_lat <= 90):
        raise ValueError("Latitude must be between -90 and 90")
    if not (-180 <= target_lon <= 180):
        raise ValueError("Longitude must be between -180 and 180")
    if not (0 < radius_km <= 1000):
        raise ValueError("radius_km must be greater than 0 and no more than 1000")


def _fetch_wells_with_events():
    """Fetches all wells and their event types, mud weights, and formations
    from Neo4j for enriched offset statistics."""
    driver = get_driver()
    query = """
    MATCH (w:Well)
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
    """
    wells = []
    try:
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                wells.append(r.data())
    except Exception as e:
        print(f"Warning: Could not fetch wells from Neo4j: {e}")
    finally:
        driver.close()
    return wells


def _fetch_nearby_wells_with_events(target_lat, target_lon, radius_km):
    """Fetches nearby wells directly using Neo4j spatial search."""
    validate_location(target_lat, target_lon, radius_km)
    driver = get_driver()
    radius_m = radius_km * 1000.0
    query = """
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
    """
    wells = []
    try:
        with driver.session() as session:
            result = session.run(query, target_lat=target_lat, target_lon=target_lon, radius_m=radius_m)
            for r in result:
                wells.append(r.data())
    except Exception as e:
        print(f"Warning: Could not fetch nearby wells from Neo4j: {e}")
    finally:
        driver.close()
    return wells


def _filter_by_radius(wells, target_lat, target_lon, radius_km):
    """Adds distance field to pre-filtered wells and sorts them."""
    nearby = []
    for w in wells:
        if w.get("lat") is not None and w.get("lon") is not None:
            dist = haversine(target_lat, target_lon, w["lat"], w["lon"])
            w["distance"] = round(dist, 2)
            if dist <= radius_km:
                nearby.append(w)
    nearby.sort(key=lambda w: w["distance"])
    return nearby


def get_nearby_well_ids(target_lat, target_lon, radius_km=10.0):
    """Returns just the set of well IDs within radius. Lightweight helper
    used by /chat for filtering FAISS results to nearby wells."""
    wells = _fetch_nearby_wells_with_events(target_lat, target_lon, radius_km)
    nearby = _filter_by_radius(wells, target_lat, target_lon, radius_km)
    return {w["id"] for w in nearby if w.get("id")}


def compute_offset_stats(nearby_wells):
    """Aggregates enriched offset statistics from a list of nearby well dicts.

    Returns a dict with original + new features:
        Original: num_offset_wells, num_offset_kicks, num_offset_losses, avg_offset_npt
        New: num_offset_stuck_pipe, num_offset_blowouts, max_offset_mud_weight,
             min_offset_mud_weight, mud_weight_range, num_formations_avg,
             has_reactive_shale, has_depleted_sand, max_offset_event_depth,
             total_offset_npt_hours, num_offset_events_total,
             nearest_offset_distance_km, num_equipment_avg,
             offset_distance_weighted_risk
    """
    n_wells = len(nearby_wells)
    n_kicks = 0
    n_losses = 0
    n_stuck_pipe = 0
    n_blowouts = 0
    all_npt = []
    all_mud_weights = []
    all_event_depths = []
    total_events = 0
    total_formations = 0
    total_equipment = 0
    has_reactive_shale = False
    has_depleted_sand = False
    nearest_distance = None
    distance_weighted_risk = 0.0

    for w in nearby_wells:
        events = w.get("events", [])
        events_clean = [e for e in events if e]
        event_type_list = [e for e in w.get("event_type_list", []) if e]

        # Count events by type
        for evt in event_type_list:
            if evt == "kick":
                n_kicks += 1
            elif evt == "loss_circulation":
                n_losses += 1
            elif evt == "stuck_pipe":
                n_stuck_pipe += 1
            elif evt == "blowout":
                n_blowouts += 1

        total_events += len(event_type_list)

        # Collect NPT hours
        for npt in (w.get("npt_list") or []):
            if npt is not None and npt > 0:
                all_npt.append(npt)

        # Collect mud weights
        for mw in (w.get("mud_weights") or []):
            if mw is not None and mw > 0:
                all_mud_weights.append(mw)

        # Collect event depths
        for ed in (w.get("event_depths") or []):
            if ed is not None and ed > 0:
                all_event_depths.append(ed)

        # Formation stats
        num_f = w.get("num_formations", 0) or 0
        total_formations += num_f

        # Equipment stats
        num_eq = w.get("num_equipment", 0) or 0
        total_equipment += num_eq

        # Lithology analysis
        lithologies = [lit.lower() for lit in (w.get("lithologies") or []) if lit]
        for lit in lithologies:
            if "shale" in lit or "clay" in lit:
                has_reactive_shale = True
            if "sand" in lit:
                # Check if this well also had losses (indicating depleted sand)
                if "loss_circulation" in events_clean:
                    has_depleted_sand = True

        # Distance tracking
        dist = w.get("distance", 0)
        if nearest_distance is None or (dist > 0 and dist < nearest_distance):
            nearest_distance = dist

        # Inverse-distance-weighted risk score
        # Each event on a nearby well contributes risk inversely proportional
        # to the well's distance
        if dist > 0:
            weight = 1.0 / max(dist, 0.1)
            well_risk_events = sum(1 for e in event_type_list
                                   if e in ("kick", "loss_circulation",
                                            "stuck_pipe", "blowout"))
            distance_weighted_risk += weight * well_risk_events

    # Compute aggregates
    avg_npt = sum(all_npt) / len(all_npt) if all_npt else 0.0
    total_npt = sum(all_npt)
    max_mud = max(all_mud_weights) if all_mud_weights else 0.0
    min_mud = min(all_mud_weights) if all_mud_weights else 0.0
    mud_range = max_mud - min_mud if all_mud_weights else 0.0
    max_event_depth = max(all_event_depths) if all_event_depths else 0.0
    avg_formations = total_formations / n_wells if n_wells > 0 else 0.0
    avg_equipment = total_equipment / n_wells if n_wells > 0 else 0.0

    return {
        # Original features
        "num_offset_wells":  n_wells,
        "num_offset_kicks":  n_kicks,
        "num_offset_losses": n_losses,
        "avg_offset_npt":    round(avg_npt, 2),
        # New features
        "num_offset_stuck_pipe":       n_stuck_pipe,
        "num_offset_blowouts":         n_blowouts,
        "max_offset_mud_weight":       round(max_mud, 2),
        "min_offset_mud_weight":       round(min_mud, 2),
        "mud_weight_range":            round(mud_range, 2),
        "num_formations_avg":          round(avg_formations, 1),
        "has_reactive_shale":          has_reactive_shale,
        "has_depleted_sand":           has_depleted_sand,
        "max_offset_event_depth":      round(max_event_depth, 1),
        "total_offset_npt_hours":      round(total_npt, 2),
        "num_offset_events_total":     total_events,
        "nearest_offset_distance_km":  nearest_distance or 0.0,
        "num_equipment_avg":           round(avg_equipment, 1),
        "offset_distance_weighted_risk": round(distance_weighted_risk, 3),
    }


def generate_offset_map(target_lat, target_lon, radius_km=10.0,
                        output_html=None):
    """
    Generates a Folium map showing offset wells within radius_km of the target.
    Colors markers based on past events with enriched popup tooltips.
    Returns (folium.Map, nearby_wells_list).
    """
    validate_location(target_lat, target_lon, radius_km)
    if output_html is None:
        output_html = os.path.join(BASE_DIR, "data", "map.html")

    wells = _fetch_nearby_wells_with_events(target_lat, target_lon, radius_km)
    nearby_wells = _filter_by_radius(wells, target_lat, target_lon, radius_km)

    # Create Map
    m = folium.Map(location=[target_lat, target_lon], zoom_start=12)

    # Target marker
    folium.Marker(
        [target_lat, target_lon],
        popup="Proposed Location",
        icon=folium.Icon(color='blue', icon='info-sign')
    ).add_to(m)

    # Offset well markers with enriched tooltips
    for w in nearby_wells:
        events_clean = [e for e in w.get("events", []) if e]

        color = 'green'
        if 'kick' in events_clean or 'blowout' in events_clean:
            color = 'red'
        elif 'loss_circulation' in events_clean or 'stuck_pipe' in events_clean:
            color = 'orange'

        events_str = ", ".join(set(events_clean)) if events_clean else "None recorded"

        # Enriched popup with mud weight and formation info
        mud_weights = w.get("mud_weights", [])
        mud_str = ""
        if mud_weights:
            mud_str = f"<br>Mud Weight: {min(mud_weights):.1f}–{max(mud_weights):.1f} ppg"

        num_formations = w.get("num_formations", 0) or 0
        npt_list = w.get("npt_list", []) or []
        total_npt = sum(n for n in npt_list if n) if npt_list else 0

        popup_html = f"""
        <b>{w.get('name') or w['id']}</b><br>
        Distance: {w['distance']:.1f} km<br>
        Events: {events_str}{mud_str}<br>
        Formations: {num_formations}<br>
        Total NPT: {total_npt:.1f} hrs
        """

        folium.CircleMarker(
            location=[w['lat'], w['lon']],
            radius=8,
            popup=folium.Popup(popup_html, max_width=300),
            color=color, fill=True, fillColor=color
        ).add_to(m)

    output_dir = os.path.dirname(output_html)
    if output_dir:
        os.makedirs(output_dir, exist_ok=True)
    m.save(output_html)

    return m, nearby_wells
