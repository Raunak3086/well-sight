import os
import pandas as pd
from graph.loader import get_driver

# FIX #13: resolve BASE_DIR so default output_path works from any working directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_DEFAULT_OUTPUT = os.path.join(BASE_DIR, "data", "ml_features.csv")


def build_feature_table(output_path=None):
    """
    Builds a feature table for ML from structured data and graph aggregates.
    FIX #13: default output_path resolves from BASE_DIR instead of CWD.
    """
    if output_path is None:
        output_path = _DEFAULT_OUTPUT

    driver = get_driver()

    # FIX #10: reduce() sums ALL events' npt_hours (old code only took [0])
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
           ANY(e IN events WHERE e.type IN ['kick', 'loss_circulation', 'stuck_pipe'])
               AS target_has_issue,
           reduce(total = 0.0, ev IN events
               WHERE ev IS NOT NULL AND ev.npt_hours IS NOT NULL |
               total + ev.npt_hours
           ) AS target_npt_hours
    """

    with driver.session() as session:
        result = session.run(query)
        data = [r.data() for r in result]

    df = pd.DataFrame(data)

    if not df.empty:
        df.fillna(0, inplace=True)
        df['risk_label'] = df['target_has_issue'].astype(int)

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        df.to_csv(output_path, index=False)
        print(f"Built feature table with {len(df)} rows at {output_path}")
        return df
    else:
        print("No data found to build features.")
        return None
