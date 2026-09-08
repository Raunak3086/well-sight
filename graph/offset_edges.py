import math
import time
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
    if threshold_km <= 0:
        raise ValueError("threshold_km must be greater than zero")
    driver = get_driver()
    
    threshold_m = threshold_km * 1000.0
    
    t0 = time.perf_counter()
    try:
        with driver.session() as session:
            query = """
        MATCH (w1:Well), (w2:Well)
        WHERE w1.well_id < w2.well_id
          AND w1.lat IS NOT NULL AND w1.lon IS NOT NULL
          AND w2.lat IS NOT NULL AND w2.lon IS NOT NULL
          AND w1.lat >= -90 AND w1.lat <= 90 AND w2.lat >= -90 AND w2.lat <= 90
          AND w1.lon >= -180 AND w1.lon <= 180 AND w2.lon >= -180 AND w2.lon <= 180
        WITH w1, w2, 
             point.distance(
               point({latitude: w1.lat, longitude: w1.lon}),
               point({latitude: w2.lat, longitude: w2.lon})
             ) AS dist_m
        WHERE dist_m <= $threshold_m
        MERGE (w1)-[r1:OFFSET_OF]->(w2) SET r1.distance_km = dist_m / 1000.0
        MERGE (w2)-[r2:OFFSET_OF]->(w1) SET r2.distance_km = dist_m / 1000.0
        RETURN count(r1) AS edges_created
        """
            result = session.run(query, threshold_m=threshold_m)
            record = result.single()
            edges_created = (record["edges_created"] * 2) if record else 0
    finally:
        driver.close()
    elapsed = time.perf_counter() - t0
    print(f"  [Timer]  Offset Edges: {elapsed:.2f}s | {edges_created} relationships (threshold={threshold_km}km)")
