import math
from .loader import get_driver

def haversine(lat1, lon1, lat2, lon2):
    """Calculate the great circle distance in kilometers between two points on the earth."""
    R = 6371.0 # Earth radius in kilometers

    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)

    dlon = lon2_rad - lon1_rad
    dlat = lat2_rad - lat1_rad

    a = math.sin(dlat / 2)**2 + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    distance = R * c
    return distance

def compute_offset_edges(threshold_km=10.0):
    """
    Fetches all wells from Neo4j, computes distances between them, 
    and creates OFFSET_OF edges for wells within threshold_km.
    """
    driver = get_driver()
    
    with driver.session() as session:
        # Fetch all wells
        result = session.run("MATCH (w:Well) RETURN w.well_id AS id, w.lat AS lat, w.lon AS lon")
        wells = [{"id": r["id"], "lat": r["lat"], "lon": r["lon"]} for r in result]
        
        edges_created = 0
        
        # Compute distances and create edges
        for i in range(len(wells)):
            for j in range(i + 1, len(wells)):
                w1 = wells[i]
                w2 = wells[j]
                
                # -- FIX #5: guard against None coordinates (== 0.0 does not catch None) --
                if not w1.get("lat") or not w1.get("lon") \
                        or not w2.get("lat") or not w2.get("lon"):
                    continue
                    
                dist = haversine(w1["lat"], w1["lon"], w2["lat"], w2["lon"])
                
                if dist <= threshold_km:
                    # Create bidirectional edges
                    query = """
                    MATCH (w1:Well {well_id: $id1}), (w2:Well {well_id: $id2})
                    MERGE (w1)-[r1:OFFSET_OF]->(w2) SET r1.distance_km = $dist
                    MERGE (w2)-[r2:OFFSET_OF]->(w1) SET r2.distance_km = $dist
                    """
                    session.run(query, id1=w1["id"], id2=w2["id"], dist=dist)
                    edges_created += 2
                    
    print(f"Computed offset edges. Created {edges_created} relationships (threshold = {threshold_km}km).")
