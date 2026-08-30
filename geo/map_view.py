import os
import folium
from graph.loader import get_driver
from graph.offset_edges import haversine

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _fetch_wells_with_events():
    """Fetches all wells and their event types from Neo4j."""
    driver = get_driver()
    query = """
    MATCH (w:Well)
    OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
    WITH w, collect(e) AS event_nodes, collect(e.type) AS event_types
    RETURN w.well_id AS id, w.name AS name,
           w.lat AS lat, w.lon AS lon,
           event_types AS events,
           [ev IN event_nodes WHERE ev.npt_hours IS NOT NULL | ev.npt_hours] AS npt_list
    """
    wells = []
    try:
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                wells.append(r.data())
    except Exception as e:
        print(f"Warning: Could not fetch wells from Neo4j: {e}")
    return wells


def _filter_by_radius(wells, target_lat, target_lon, radius_km):
    """Filters wells to those within radius_km and adds distance field."""
    nearby = []
    for w in wells:
        if w.get("lat") is not None and w.get("lon") is not None:
            dist = haversine(target_lat, target_lon, w["lat"], w["lon"])
            if dist <= radius_km:
                w["distance"] = round(dist, 2)
                nearby.append(w)
    nearby.sort(key=lambda w: w["distance"])
    return nearby


def get_nearby_well_ids(target_lat, target_lon, radius_km=10.0):
    """Returns just the set of well IDs within radius. Lightweight helper
    used by /chat for filtering FAISS results to nearby wells."""
    wells = _fetch_wells_with_events()
    nearby = _filter_by_radius(wells, target_lat, target_lon, radius_km)
    return {w["id"] for w in nearby if w.get("id")}


def compute_offset_stats(nearby_wells):
    """Aggregates offset statistics from a list of nearby well dicts.

    Returns a dict with:
        num_offset_wells, num_offset_kicks, num_offset_losses, avg_offset_npt
    """
    n_wells = len(nearby_wells)
    n_kicks = 0
    n_losses = 0
    all_npt = []

    for w in nearby_wells:
        events = w.get("events", [])
        events_clean = [e for e in events if e]
        if "kick" in events_clean or "blowout" in events_clean:
            n_kicks += 1
        if "loss_circulation" in events_clean:
            n_losses += 1

        # Collect NPT hours from the npt_list returned by the Cypher query
        for npt in (w.get("npt_list") or []):
            if npt is not None and npt > 0:
                all_npt.append(npt)

    avg_npt = sum(all_npt) / len(all_npt) if all_npt else 0.0

    return {
        "num_offset_wells":  n_wells,
        "num_offset_kicks":  n_kicks,
        "num_offset_losses": n_losses,
        "avg_offset_npt":    round(avg_npt, 2),
    }


def generate_offset_map(target_lat, target_lon, radius_km=10.0,
                        output_html=None):
    """
    Generates a Folium map showing offset wells within radius_km of the target.
    Colors markers based on past events.
    Returns (folium.Map, nearby_wells_list).
    """
    if output_html is None:
        output_html = os.path.join(BASE_DIR, "data", "map.html")

    wells = _fetch_wells_with_events()
    nearby_wells = _filter_by_radius(wells, target_lat, target_lon, radius_km)

    # Create Map
    m = folium.Map(location=[target_lat, target_lon], zoom_start=12)

    # Target marker
    folium.Marker(
        [target_lat, target_lon],
        popup="Proposed Location",
        icon=folium.Icon(color='blue', icon='info-sign')
    ).add_to(m)

    # Offset well markers
    for w in nearby_wells:
        events_clean = [e for e in w.get("events", []) if e]

        color = 'green'
        if 'kick' in events_clean or 'blowout' in events_clean:
            color = 'red'
        elif 'loss_circulation' in events_clean or 'stuck_pipe' in events_clean:
            color = 'orange'

        events_str = ", ".join(set(events_clean)) if events_clean else "None recorded"

        popup_html = f"""
        <b>{w.get('name') or w['id']}</b><br>
        Distance: {w['distance']:.1f} km<br>
        Events: {events_str}
        """

        folium.CircleMarker(
            location=[w['lat'], w['lon']],
            radius=8,
            popup=folium.Popup(popup_html, max_width=300),
            color=color, fill=True, fillColor=color
        ).add_to(m)

    os.makedirs(os.path.dirname(output_html), exist_ok=True)
    m.save(output_html)

    return m, nearby_wells
