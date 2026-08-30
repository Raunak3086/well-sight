import os
import folium
from graph.loader import get_driver
from graph.offset_edges import haversine

# FIX #13: resolve BASE_DIR so paths work from any working directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def generate_offset_map(target_lat, target_lon, radius_km=10.0,
                        output_html=None):
    """
    Generates a Folium map showing offset wells within radius_km of the target.
    Colors markers based on past events.

    FIX #12: map is now saved to disk via output_html (defaults to
             data/map.html resolved from project root).
    """
    # FIX #13: default output path resolved from BASE_DIR
    if output_html is None:
        output_html = os.path.join(BASE_DIR, "data", "map.html")

    driver = get_driver()

    query = """
    MATCH (w:Well)
    OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
    WITH w, collect(e.type) AS events
    RETURN w.well_id AS id, w.name AS name, w.lat AS lat, w.lon AS lon, events
    """

    wells = []
    try:
        with driver.session() as session:
            result = session.run(query)
            for r in result:
                wells.append(r.data())
    except Exception as e:
        print(f"Warning: Could not fetch wells from Neo4j: {e}")
        # Continue with empty wells list if DB is down

    # Filter wells by distance to target
    nearby_wells = []
    for w in wells:
        if w.get("lat") is not None and w.get("lon") is not None:
            dist = haversine(target_lat, target_lon, w["lat"], w["lon"])
            if dist <= radius_km:
                w["distance"] = dist
                nearby_wells.append(w)

    # Create Map
    m = folium.Map(location=[target_lat, target_lon], zoom_start=12)

    # Add target marker
    folium.Marker(
        [target_lat, target_lon],
        popup="Proposed Location",
        icon=folium.Icon(color='blue', icon='info-sign')
    ).add_to(m)

    # Add offset well markers
    for w in nearby_wells:
        # Determine color based on events
        color = 'green'
        if 'kick' in w['events'] or 'blowout' in w['events']:
            color = 'red'
        elif 'loss_circulation' in w['events'] or 'stuck_pipe' in w['events']:
            color = 'orange'

        # Clean up events list (remove None)
        events_clean = [e for e in w['events'] if e]
        events_str = ", ".join(set(events_clean)) if events_clean else "None recorded"

        popup_html = f"""
        <b>{w.get('name', w['id'])}</b><br>
        Distance: {w['distance']:.1f} km<br>
        Events: {events_str}
        """

        folium.CircleMarker(
            location=[w['lat'], w['lon']],
            radius=8,
            popup=folium.Popup(popup_html, max_width=300),
            color=color,
            fill=True,
            fillColor=color
        ).add_to(m)

    # FIX #12: actually save the map to disk (was never called before)
    os.makedirs(os.path.dirname(output_html), exist_ok=True)
    m.save(output_html)

    return m, nearby_wells
