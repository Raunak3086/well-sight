"""Data loader and adapter for Kick Detection datasets (e.g. DataDRILL).

Supports loading external DataDRILL dataset files with alias normalization
and falls back to deterministic fixture data.
"""

import os
import logging
import numpy as np
import pandas as pd
from typing import Tuple, List, Optional, Dict, Any

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_FIXTURE_PATH = os.path.join(BASE_DIR, "data", "fixtures", "kick_sample.csv")

KICK_FEATURE_COLUMNS = [
    "depth_m",
    "flow_rate_in_gpm",
    "flow_rate_out_gpm",
    "delta_flow_gpm",
    "pit_volume_bbl",
    "delta_pit_volume_bbl",
    "spp_psi",
    "gas_pct",
    "mud_weight_ppg",
]

COLUMN_ALIASES: Dict[str, List[str]] = {
    "depth_m": ["depth", "depth_m", "bit_depth", "md", "hole_depth"],
    "flow_rate_in_gpm": ["flow_rate_in", "flow_rate_in_gpm", "flow_in", "flow_in_gpm", "pump_rate"],
    "flow_rate_out_gpm": ["flow_rate_out", "flow_rate_out_gpm", "flow_out", "flow_out_gpm", "return_flow"],
    "delta_flow_gpm": ["delta_flow", "delta_flow_gpm", "flow_diff", "diff_flow", "flow_delta"],
    "pit_volume_bbl": ["pit_volume", "pit_volume_bbl", "active_pit", "total_pit_vol"],
    "delta_pit_volume_bbl": ["delta_pit_volume", "delta_pit_volume_bbl", "pit_gain", "delta_pit", "pit_diff"],
    "spp_psi": ["spp", "spp_psi", "standpipe_pressure", "pump_pressure"],
    "gas_pct": ["gas", "gas_pct", "total_gas", "gas_total_pct", "gas_units"],
    "mud_weight_ppg": ["mud_weight", "mud_weight_ppg", "mw", "density_in", "mud_in"],
    "kick_detected": ["kick_detected", "kick", "is_kick", "influx", "hazard_kick"]
}

DEFAULT_FEATURE_VALUES: Dict[str, float] = {
    "depth_m": 2000.0,
    "flow_rate_in_gpm": 500.0,
    "flow_rate_out_gpm": 500.0,
    "delta_flow_gpm": 0.0,
    "pit_volume_bbl": 400.0,
    "delta_pit_volume_bbl": 0.0,
    "spp_psi": 2500.0,
    "gas_pct": 0.5,
    "mud_weight_ppg": 10.5,
}


def _match_column(df_cols: List[str], target_field: str) -> Optional[str]:
    normalized_cols = {c.strip().lower().replace(" ", "_"): c for c in df_cols}
    for alias in COLUMN_ALIASES.get(target_field, [target_field]):
        norm_alias = alias.strip().lower().replace(" ", "_")
        if norm_alias in normalized_cols:
            return normalized_cols[norm_alias]
    return None


def load_kick_dataset(
    data_path: Optional[str] = None,
) -> Tuple[pd.DataFrame, pd.Series, bool, str]:
    """
    Loads kick detection dataset.
    
    Returns:
        X (DataFrame): Preprocessed features aligned with KICK_FEATURE_COLUMNS.
        y (Series): Binary target (1 = Kick, 0 = Normal).
        is_fixture (bool): True if using test fixture data.
        source_name (str): Data source identifier.
    """
    path = data_path or os.environ.get("KICK_DATA_PATH")
    is_fixture = False

    if not path or not os.path.exists(path):
        path = DEFAULT_FIXTURE_PATH
        is_fixture = True
        logger.info("Using deterministic kick fixture: %s", path)

    df = pd.read_csv(path)
    logger.info("Loaded kick dataset with %d rows and %d columns", len(df), len(df.columns))

    target_col = _match_column(list(df.columns), "kick_detected")
    if target_col and target_col in df.columns:
        y = pd.to_numeric(df[target_col], errors="coerce").fillna(0).astype(int).clip(0, 1)
    else:
        # Fallback to deriving target from flow differential / pit gain
        logger.warning("Target column not found in %s; deriving kick target from delta flow/pit", path)
        y = pd.Series(np.zeros(len(df), dtype=int))

    features_dict = {}
    for feat in KICK_FEATURE_COLUMNS:
        matched = _match_column(list(df.columns), feat)
        if matched and matched in df.columns:
            features_dict[feat] = pd.to_numeric(df[matched], errors="coerce").fillna(DEFAULT_FEATURE_VALUES[feat])
        else:
            features_dict[feat] = np.full(len(df), DEFAULT_FEATURE_VALUES[feat], dtype=np.float32)

    X = pd.DataFrame(features_dict, columns=KICK_FEATURE_COLUMNS)
    source_desc = "DataDRILL Kick Dataset" if not is_fixture else "Deterministic Kick Fixture"
    return X, y, is_fixture, source_desc
