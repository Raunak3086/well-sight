"""
Rolling Feature Engine & Derivatives for Drilling Telemetry
===========================================================
Calculates rolling window statistics (mean, std, min, max) and
time-derivatives (dROP/dt, dTorque/dt, dSPP/dt, dFlow/dt, dWOB/dt)
to feed the ML anomaly detection pipeline.

Handles irregular intervals, zero time differences, and missing channels
safely without crashing.
"""

import collections
import math
from typing import Any, Dict, List, Optional, Tuple


# Deterministic 25-feature vector names for ML Anomaly Detection
FEATURE_NAMES: List[str] = [
    # 1. Base telemetry parameters (10)
    "rop_m_hr",
    "wob_klb",
    "rpm",
    "torque_kft_lb",
    "standpipe_pressure_psi",
    "flow_rate_gpm",
    "mud_weight_in_ppg",
    "ecd",
    "hook_load_klb",
    "gas_units",

    # 2. Rolling averages (5)
    "rolling_mean_rop",
    "rolling_mean_torque",
    "rolling_mean_spp",
    "rolling_mean_flow",
    "rolling_mean_wob",

    # 3. Rolling standard deviations (5)
    "rolling_std_rop",
    "rolling_std_torque",
    "rolling_std_spp",
    "rolling_std_flow",
    "rolling_std_wob",

    # 4. First-order time derivatives (5)
    "d_rop_dt",
    "d_torque_dt",
    "d_spp_dt",
    "d_flow_dt",
    "d_wob_dt",
]


class RollingFeatureEngine:
    """
    Maintains a bounded sliding window of telemetry records and computes
    statistical rolling features and derivatives.
    """

    def __init__(self, window_size: int = 20):
        self.window_size = max(3, window_size)
        self.buffer: collections.deque = collections.deque(maxlen=self.window_size)

    def reset(self):
        """Clears buffer state."""
        self.buffer.clear()

    def add_point(self, point: Dict[str, Any]) -> Dict[str, float]:
        """
        Appends a telemetry data point and returns the updated 25-feature dictionary.
        """
        # Store a sanitized shallow copy
        clean_point = {
            "timestamp": float(point.get("timestamp") or 0.0),
            "depth_m": float(point.get("depth_m") or 0.0),
            "rop_m_hr": float(point.get("rop_m_hr") or 0.0),
            "wob_klb": float(point.get("wob_klb") or 0.0),
            "rpm": float(point.get("rpm") or 0.0),
            "torque_kft_lb": float(point.get("torque_kft_lb") or 0.0),
            "standpipe_pressure_psi": float(point.get("standpipe_pressure_psi") or 0.0),
            "flow_rate_gpm": float(point.get("flow_rate_gpm") or 0.0),
            "mud_weight_in_ppg": float(point.get("mud_weight_in_ppg") or 10.0),
            "ecd": float(point.get("ecd") or point.get("mud_weight_in_ppg") or 10.3),
            "hook_load_klb": float(point.get("hook_load_klb") or 180.0),
            "gas_units": float(point.get("gas_units") or 10.0),
        }

        self.buffer.append(clean_point)
        return self.compute_features(clean_point)

    def compute_features(self, current_point: Dict[str, Any]) -> Dict[str, float]:
        """
        Computes all rolling statistics and derivatives relative to the current buffer.
        """
        # 1. Base parameters
        features: Dict[str, float] = {
            "rop_m_hr": float(current_point.get("rop_m_hr", 0.0)),
            "wob_klb": float(current_point.get("wob_klb", 0.0)),
            "rpm": float(current_point.get("rpm", 0.0)),
            "torque_kft_lb": float(current_point.get("torque_kft_lb", 0.0)),
            "standpipe_pressure_psi": float(current_point.get("standpipe_pressure_psi", 0.0)),
            "flow_rate_gpm": float(current_point.get("flow_rate_gpm", 0.0)),
            "mud_weight_in_ppg": float(current_point.get("mud_weight_in_ppg", 10.0)),
            "ecd": float(current_point.get("ecd", 10.3)),
            "hook_load_klb": float(current_point.get("hook_load_klb", 180.0)),
            "gas_units": float(current_point.get("gas_units", 10.0)),
        }

        # 2. Extract series from buffer for rolling calculations
        n = len(self.buffer)
        if n == 0:
            # Fallback if called before adding
            for name in ["rop", "torque", "spp", "flow", "wob"]:
                features[f"rolling_mean_{name}"] = features.get(
                    "rop_m_hr" if name == "rop" else f"{name}_klb" if name == "wob" else f"standpipe_pressure_psi" if name == "spp" else f"{name}_gpm" if name == "flow" else f"{name}_kft_lb",
                    0.0,
                )
                features[f"rolling_std_{name}"] = 0.0
                features[f"d_{name}_dt"] = 0.0
            return features

        rop_series = [p["rop_m_hr"] for p in self.buffer]
        torque_series = [p["torque_kft_lb"] for p in self.buffer]
        spp_series = [p["standpipe_pressure_psi"] for p in self.buffer]
        flow_series = [p["flow_rate_gpm"] for p in self.buffer]
        wob_series = [p["wob_klb"] for p in self.buffer]

        # Helper for mean and population std
        def _calc_stats(series: List[float]) -> Tuple[float, float]:
            if not series:
                return 0.0, 0.0
            mean_val = sum(series) / len(series)
            if len(series) <= 1:
                return mean_val, 0.0
            var_val = sum((x - mean_val) ** 2 for x in series) / len(series)
            return mean_val, math.sqrt(var_val)

        mean_rop, std_rop = _calc_stats(rop_series)
        mean_torq, std_torq = _calc_stats(torque_series)
        mean_spp, std_spp = _calc_stats(spp_series)
        mean_flow, std_flow = _calc_stats(flow_series)
        mean_wob, std_wob = _calc_stats(wob_series)

        features["rolling_mean_rop"] = round(mean_rop, 3)
        features["rolling_std_rop"] = round(std_rop, 3)
        features["rolling_mean_torque"] = round(mean_torq, 3)
        features["rolling_std_torque"] = round(std_torq, 3)
        features["rolling_mean_spp"] = round(mean_spp, 3)
        features["rolling_std_spp"] = round(std_spp, 3)
        features["rolling_mean_flow"] = round(mean_flow, 3)
        features["rolling_std_flow"] = round(std_flow, 3)
        features["rolling_mean_wob"] = round(mean_wob, 3)
        features["rolling_std_wob"] = round(std_wob, 3)

        # 3. Derivatives calculation dY/dt
        # Using the last two points in buffer
        if n >= 2:
            prev = self.buffer[-2]
            curr = self.buffer[-1]
            dt = curr["timestamp"] - prev["timestamp"]

            # Safe time-delta check (protect against zero/negative dt or duplicate timestamps)
            if dt > 0.001:
                features["d_rop_dt"] = round((curr["rop_m_hr"] - prev["rop_m_hr"]) / dt, 4)
                features["d_torque_dt"] = round((curr["torque_kft_lb"] - prev["torque_kft_lb"]) / dt, 4)
                features["d_spp_dt"] = round((curr["standpipe_pressure_psi"] - prev["standpipe_pressure_psi"]) / dt, 4)
                features["d_flow_dt"] = round((curr["flow_rate_gpm"] - prev["flow_rate_gpm"]) / dt, 4)
                features["d_wob_dt"] = round((curr["wob_klb"] - prev["wob_klb"]) / dt, 4)
            else:
                features["d_rop_dt"] = 0.0
                features["d_torque_dt"] = 0.0
                features["d_spp_dt"] = 0.0
                features["d_flow_dt"] = 0.0
                features["d_wob_dt"] = 0.0
        else:
            features["d_rop_dt"] = 0.0
            features["d_torque_dt"] = 0.0
            features["d_spp_dt"] = 0.0
            features["d_flow_dt"] = 0.0
            features["d_wob_dt"] = 0.0

        return features

    def to_feature_vector(self, features: Dict[str, float]) -> List[float]:
        """
        Converts the feature dictionary into a deterministic 1D list matching FEATURE_NAMES.
        """
        return [float(features.get(name, 0.0)) for name in FEATURE_NAMES]
