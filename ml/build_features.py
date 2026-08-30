import os
import pandas as pd
from graph.loader import get_driver

def build_feature_table(output_path="data/ml_features.csv"):
    """
    Builds a feature table for ML from structured data and graph aggregates.
    """
    driver = get_driver()
    
    # Query to get base well data and aggregated graph features
    query = """
    MATCH (w:Well)
    OPTIONAL MATCH (w)-[:EXPERIENCED]->(e:Event)
    WITH w, collect(e) as events
    
    OPTIONAL MATCH (w)-[r:OFFSET_OF]->(offset_w:Well)
    OPTIONAL MATCH (offset_w)-[:EXPERIENCED]->(oe:Event)
    
    WITH w, events, 
         count(DISTINCT offset_w) as num_offset_wells,
         sum(CASE WHEN oe.type = 'kick' THEN 1 ELSE 0 END) as num_offset_kicks,
         sum(CASE WHEN oe.type = 'loss_circulation' THEN 1 ELSE 0 END) as num_offset_losses,
         avg(oe.npt_hours) as avg_offset_npt
         
    RETURN w.well_id AS well_id,
           w.total_depth_m AS total_depth,
           num_offset_wells,
           num_offset_kicks,
           num_offset_losses,
           coalesce(avg_offset_npt, 0) AS avg_offset_npt,
           sum(CASE WHEN ANY(e IN events WHERE e.type IN ['kick', 'loss_circulation', 'stuck_pipe']) THEN 1 ELSE 0 END) > 0 AS target_has_issue,
           sum(CASE WHEN coalesce([ev IN events WHERE ev IS NOT NULL | ev.npt_hours][0], 0) > 0 THEN [ev IN events WHERE ev IS NOT NULL | ev.npt_hours][0] ELSE 0 END) AS target_npt_hours
    """
    
    with driver.session() as session:
        result = session.run(query)
        data = [r.data() for r in result]
        
    df = pd.DataFrame(data)
    
    # Simple feature engineering / imputation
    if not df.empty:
        df.fillna(0, inplace=True)
        # Create a binary risk label
        df['risk_label'] = df['target_has_issue'].astype(int)
        
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        df.to_csv(output_path, index=False)
        print(f"Built feature table with {len(df)} rows at {output_path}")
        return df
    else:
        print("No data found to build features.")
        return None
