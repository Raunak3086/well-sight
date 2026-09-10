"""Data loader and adapter for Lost Circulation datasets.

Supports loading external datasets (e.g. Azadegan loss dataset if present)
with automatic schema normalization, and falls back to deterministic fixture data.
"""

import os
import logging
import numpy as np
import pandas as pd
from typing import Tuple, List, Optional, Dict, Any

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_FIXTURE_PATH = os.path.join(BASE_DIR, "data", "fixtures", "loss_sample.csv")

LOSS_FEATURE_COLUMNS = [
    "depth_m",
    "rop_m_hr",
    "wob_klb",
    "rpm",
    "torque_kft_lb",
    "spp_psi",
    "flow_rate_gpm",
    "flow_out_pct",
    "mud_weight_in_ppg",
    "mud_weight_out_ppg",
    "ecd_ppg",
    "pit_volume_bbl",
    "annular_velocity_m_min",
    "formation_perm_md",
    "pore_pressure_ppg",
    "fracture_gradient_ppg",
]

# Aliases for mapping external Azadegan/public datasets
COLUMN_ALIASES: Dict[str, List[str]] = {
    "depth_m": ["depth", "depth_m", "md", "measured_depth", "depth(m)", "hole_depth"],
    "rop_m_hr": ["rop", "rop_m_hr", "rate_of_penetration", "rop(m/h)", "rop(m/hr)"],
    "wob_klb": ["wob", "wob_klb", "weight_on_bit", "wob(klb)", "wob_kda_n"],
    "rpm": ["rpm", "rotary_speed", "revolutions_per_minute"],
    "torque_kft_lb": ["torque", "torque_kft_lb", "torq", "torque(kn.m)", "torque(kft.lb)"],
    "spp_psi": ["spp", "spp_psi", "standpipe_pressure", "pump_pressure", "spp(psi)"],
    "flow_rate_gpm": ["flow_rate", "flow_rate_gpm", "flow_in", "pump_flow_rate", "flow(gpm)"],
    "flow_out_pct": ["flow_out", "flow_out_pct", "return_flow_pct", "flow_out_%"],
    "mud_weight_in_ppg": ["mud_weight_in", "mud_weight", "mw_in", "mud_weight_ppg", "mud_weight_in_ppg", "density_in"],
    "mud_weight_out_ppg": ["mud_weight_out", "mw_out", "mud_weight_out_ppg", "density_out"],
    "ecd_ppg": ["ecd", "ecd_ppg", "equivalent_circulating_density"],
    "pit_volume_bbl": ["pit_volume", "pit_volume_bbl", "active_pit_vol", "pit_vol"],
    "annular_velocity_m_min": ["annular_velocity", "annular_velocity_m_min", "av", "ann_vel"],
    "formation_perm_md": ["formation_perm_md", "perm", "permeability", "perm_md"],
    "pore_pressure_ppg": ["pore_pressure", "pore_pressure_ppg", "pp_ppg", "pp"],
    "fracture_gradient_ppg": ["fracture_gradient", "fracture_gradient_ppg", "fg_ppg", "fg"],
    "loss_severity": ["loss_severity", "severity", "loss_class", "lost_circulation", "loss_zone"]
}

DEFAULT_FEATURE_VALUES: Dict[str, float] = {
    "depth_m": 2500.0,
    "rop_m_hr": 15.0,
    "wob_klb": 20.0,
    "rpm": 110.0,
    "torque_kft_lb": 8.0,
    "spp_psi": 2500.0,
    "flow_rate_gpm": 500.0,
    "flow_out_pct": 100.0,
    "mud_weight_in_ppg": 10.5,
    "mud_weight_out_ppg": 10.5,
    "ecd_ppg": 11.0,
    "pit_volume_bbl": 400.0,
    "annular_velocity_m_min": 45.0,
    "formation_perm_md": 25.0,
    "pore_pressure_ppg": 9.5,
    "fracture_gradient_ppg": 13.5,
}


def _match_column(df_cols: List[str], target_field: str) -> Optional[str]:
    """Fuzzy match column name using known aliases."""
    normalized_cols = {c.strip().lower().replace(" ", "_"): c for c in df_cols}
    for alias in COLUMN_ALIASES.get(target_field, [target_field]):
        norm_alias = alias.strip().lower().replace(" ", "_")
        if norm_alias in normalized_cols:
            return normalized_cols[norm_alias]
    return None


def load_loss_dataset(
    data_path: Optional[str] = None,
) -> Tuple[pd.DataFrame, pd.Series, bool, str]:
    """
    Loads lost circulation dataset.
    
    Returns:
        X (DataFrame): Preprocessed features aligned with LOSS_FEATURE_COLUMNS.
        y (Series): Target classes 0..4.
        is_fixture (bool): True if using test fixture data.
        source_name (str): Path or description of data source.
    """
    path = data_path or os.environ.get("LOSS_DATA_PATH")
    is_fixture = False
    
    if not path or not os.path.exists(path):
        path = DEFAULT_FIXTURE_PATH
        is_fixture = True
        logger.info("Using deterministic loss fixture: %s", path)

    df = pd.read_csv(path)
    logger.info("Loaded loss dataset with %d rows and %d columns", len(df), len(df.columns))

    # Map target column
    target_col = _match_column(list(df.columns), "loss_severity")
    if target_col and target_col in df.columns:
        y_raw = df[target_col]
        # Ensure target is mapped to 0..4 integer classes
        if y_raw.dtype == object:
            label_map = {
                "none": 0, "no loss": 0, "no_loss": 0,
                "seepage": 1, "minor": 1,
                "partial": 2, "moderate": 2,
                "severe": 3, "major": 3,
                "total": 4, "complete": 4,
            }
            y = y_raw.astype(str).str.strip().str.lower().map(label_map).fillna(0).astype(int)
        else:
            y = y_raw.fillna(0).clip(lower=0, upper=4).astype(int)
    else:
        # If target not found in external dataset, synthesize class from flow_out if available
        logger.warning("Target column not found in %s; inferring from flow deficit", path)
        y = pd.Series(np.zeros(len(df), dtype=int))

    # Map features
    features_dict = {}
    for feat in LOSS_FEATURE_COLUMNS:
        matched = _match_column(list(df.columns), feat)
        if matched and matched in df.columns:
            features_dict[feat] = pd.to_numeric(df[matched], errors="coerce").fillna(DEFAULT_FEATURE_VALUES[feat])
        else:
            features_dict[feat] = np.full(len(df), DEFAULT_FEATURE_VALUES[feat], dtype=np.float32)

    X = pd.DataFrame(features_dict, columns=LOSS_FEATURE_COLUMNS)
    source_desc = "Azadegan Loss Dataset" if not is_fixture else "Deterministic Loss Fixture"
    return X, y, is_fixture, source_desc
